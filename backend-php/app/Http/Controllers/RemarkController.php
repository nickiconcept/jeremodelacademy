<?php

namespace App\Http\Controllers;

use App\Models\ReportCardRemark;
use App\Models\SystemSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class RemarkController extends Controller
{
    private const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

    private const BATCH_CHUNK_SIZE = 8;

    private const ANGLE_HINTS = [
        'Lead with the student\'s clearest academic win, then connect it to a practical daily habit.',
        'Open with how steady effort or term progress shows in their work, then offer warm encouragement.',
        'Highlight classroom conduct, skills, or attendance alongside overall academic standing.',
        'Start directly with the student\'s first name and focus on confidence plus one helpful next step.',
        'Open with balanced recognition of their strengths before giving a forward-looking closing note.',
    ];

    /**
     * Get remarks for a student for a specific term and year.
     */
    public function getRemark($student_id, Request $request)
    {
        $user = $this->authenticatedUser();
        $classId = DB::table('students')->where('id', $student_id)->value('class_id');
        abort_unless(
            $user && (
                $user->role === 'admin'
                || ($user->role === 'student' && (string) $user->id === (string) $student_id)
                || ($classId && $user->role === 'teacher' && $this->teacherIsFormMaster($classId))
            ),
            403
        );

        $term = $request->query('term');
        $academic_year = $request->query('year');

        $remark = ReportCardRemark::where('student_id', $student_id)
            ->where('term', $term)
            ->where('academic_year', $academic_year)
            ->first();

        return response()->json($remark);
    }

    /**
     * Get saved remarks for every student in a class for status badges & counterpart context.
     */
    public function getClassRemarks($classId, Request $request)
    {
        $user = $this->authenticatedUser();
        abort_unless(
            $user && (
                $user->role === 'admin'
                || ($user->role === 'teacher' && $this->teacherIsFormMaster((int) $classId))
            ),
            403
        );

        $term = $request->query('term');
        $academic_year = $request->query('year');

        $studentIds = DB::table('students')
            ->where('class_id', $classId)
            ->pluck('id');

        if ($studentIds->isEmpty()) {
            return response()->json((object) []);
        }

        $remarks = ReportCardRemark::whereIn('student_id', $studentIds)
            ->where('term', $term)
            ->where('academic_year', $academic_year)
            ->get()
            ->keyBy('student_id');

        return response()->json((object) $remarks->all());
    }

    /**
     * Save a manual remark without wiping the other role's remark.
     */
    public function saveRemark(Request $request)
    {
        $validated = $request->validate([
            'student_id' => 'required|exists:users,id',
            'term' => 'required|string',
            'academic_year' => 'required|string',
            'class_teacher_remark' => 'nullable|string',
            'principal_remark' => 'nullable|string',
        ]);

        $user = $this->authenticatedUser();
        $classId = DB::table('students')->where('id', $validated['student_id'])->value('class_id');
        abort_unless(
            $user && (
                $user->role === 'admin'
                || ($classId && $user->role === 'teacher' && $this->teacherIsFormMaster($classId))
            ),
            403
        );

        $remark = ReportCardRemark::firstOrNew([
            'student_id' => $validated['student_id'],
            'term' => $validated['term'],
            'academic_year' => $validated['academic_year'],
        ]);

        if (array_key_exists('class_teacher_remark', $validated)) {
            $remark->class_teacher_remark = $validated['class_teacher_remark'];
        }
        if ($user->role === 'admin' && array_key_exists('principal_remark', $validated)) {
            $remark->principal_remark = $validated['principal_remark'];
        }
        $remark->is_ai_generated = false;
        $remark->save();

        return response()->json(['message' => 'Remark saved successfully', 'remark' => $remark]);
    }

    /**
     * Generate AI Remarks for a single student using Google Gemini API.
     */
    public function generateAIRemark(Request $request)
    {
        $validated = $request->validate([
            'student_id' => 'required|exists:users,id',
            'term' => 'required|string',
            'academic_year' => 'required|string',
            'type' => 'required|in:teacher,principal',
            'include_attendance' => 'sometimes|boolean',
        ]);

        $user = $this->authenticatedUser();
        $classId = DB::table('students')->where('id', $validated['student_id'])->value('class_id');
        $allowedTeacher = $user && $user->role === 'teacher' && $classId && $this->teacherIsFormMaster($classId) && $validated['type'] === 'teacher';
        abort_unless($user && ($user->role === 'admin' || $allowedTeacher), 403);

        [$configError, $apiKey, $model] = $this->resolveAiConfig();
        if ($configError) {
            return $configError;
        }

        $includeAttendance = (bool) ($validated['include_attendance'] ?? false);
        $classContext = $classId ? $this->buildClassMetrics((int) $classId, $validated['term'], $validated['academic_year']) : null;
        $evidence = $this->buildStudentEvidence(
            (int) $validated['student_id'],
            $validated['term'],
            $validated['academic_year'],
            $validated['type'],
            $classContext,
            null,
            $includeAttendance
        );

        if (! $evidence['has_enough_data']) {
            return response()->json([
                'message' => 'There is not enough recorded student performance to generate a remark.',
            ], 422);
        }

        $result = $this->requestSingleGeminiRemark($evidence, $validated['type'], $apiKey, $model);
        if ($result['status'] !== 'generated') {
            return response()->json(['message' => $result['message']], $result['http_status'] ?? 502);
        }

        $remark = $this->persistGeneratedRemark(
            (int) $validated['student_id'],
            $validated['term'],
            $validated['academic_year'],
            $validated['type'],
            $result['text']
        );

        return response()->json([
            'message' => 'Remark generated successfully',
            'remark' => $remark,
        ]);
    }

    /**
     * Generate missing AI remarks for all active students in a class using chunked batches for variety & speed.
     */
    public function generateBulkAIRemarks(Request $request)
    {
        $validated = $request->validate([
            'class_id' => 'required|exists:classes,id',
            'term' => 'required|string',
            'academic_year' => 'required|string',
            'type' => 'required|in:teacher,principal',
            'overwrite' => 'sometimes|boolean',
            'include_attendance' => 'sometimes|boolean',
        ]);

        $user = $this->authenticatedUser();
        $allowedTeacher = $user && $user->role === 'teacher' && $this->teacherIsFormMaster((int) $validated['class_id']) && $validated['type'] === 'teacher';
        abort_unless($user && ($user->role === 'admin' || $allowedTeacher), 403);

        [$configError, $apiKey, $model] = $this->resolveAiConfig();
        if ($configError) {
            return $configError;
        }

        if (function_exists('set_time_limit')) {
            @set_time_limit(180);
        }

        $classId = (int) $validated['class_id'];
        $overwrite = (bool) ($validated['overwrite'] ?? false);
        $includeAttendance = (bool) ($validated['include_attendance'] ?? false);
        $remarkField = $validated['type'] === 'teacher' ? 'class_teacher_remark' : 'principal_remark';

        $studentIds = DB::table('students')
            ->where('class_id', $classId)
            ->where('status', 'active')
            ->orderBy('id')
            ->pluck('id');

        $existingRemarks = ReportCardRemark::whereIn('student_id', $studentIds)
            ->where('term', $validated['term'])
            ->where('academic_year', $validated['academic_year'])
            ->get()
            ->keyBy('student_id');

        $classContext = $this->buildClassMetrics($classId, $validated['term'], $validated['academic_year']);

        $generated = 0;
        $skipped = 0;
        $insufficientData = 0;
        $failed = 0;
        $lastError = null;
        $remarksByStudent = [];
        $pendingEvidence = [];

        foreach ($studentIds as $studentId) {
            $existing = $existingRemarks->get($studentId);
            if (! $overwrite && $existing && trim((string) $existing->{$remarkField}) !== '') {
                $skipped++;
                $remarksByStudent[(string) $studentId] = $existing;
                continue;
            }

            $evidence = $this->buildStudentEvidence(
                (int) $studentId,
                $validated['term'],
                $validated['academic_year'],
                $validated['type'],
                $classContext,
                $existing,
                $includeAttendance
            );

            if (! $evidence['has_enough_data']) {
                $insufficientData++;
                continue;
            }

            $pendingEvidence[] = $evidence;
        }

        $abortBatch = false;
        foreach (array_chunk($pendingEvidence, self::BATCH_CHUNK_SIZE) as $chunk) {
            if ($abortBatch) {
                break;
            }

            $batchResult = count($chunk) > 1
                ? $this->requestBatchGeminiRemarks($chunk, $validated['type'], $apiKey, $model)
                : ['status' => 'fallback', 'remarks' => []];

            if ($batchResult['status'] === 'fatal_error') {
                $failed += count($chunk);
                $lastError = $batchResult['message'];
                break;
            }

            $batchTexts = $batchResult['remarks'] ?? [];
            foreach ($chunk as $evidence) {
                $sid = (string) $evidence['student_id'];
                $text = trim((string) ($batchTexts[$sid] ?? ''));

                if ($text === '') {
                    $singleResult = $this->requestSingleGeminiRemark($evidence, $validated['type'], $apiKey, $model);
                    if ($singleResult['status'] === 'generated') {
                        $text = $singleResult['text'];
                    } else {
                        $failed++;
                        $lastError = $singleResult['message'];
                        if (! empty($singleResult['stop_batch'])) {
                            $abortBatch = true;
                            break;
                        }
                        continue;
                    }
                }

                $savedRemark = $this->persistGeneratedRemark(
                    (int) $evidence['student_id'],
                    $validated['term'],
                    $validated['academic_year'],
                    $validated['type'],
                    $text
                );
                $generated++;
                $remarksByStudent[$sid] = $savedRemark;
            }
        }

        return response()->json([
            'message' => "Generated {$generated} AI remark(s). Skipped {$skipped} existing.",
            'summary' => [
                'total_students' => $studentIds->count(),
                'generated' => $generated,
                'skipped' => $skipped,
                'insufficient_data' => $insufficientData,
                'failed' => $failed,
                'last_error' => $lastError,
            ],
            'remarks' => (object) $remarksByStudent,
        ]);
    }

    private function resolveAiConfig(): array
    {
        $setting = SystemSetting::latest('id')->first();
        if (! $setting || $setting->remark_generation_mode !== 'ai') {
            return [response()->json(['message' => 'AI generation is not enabled in Settings -> Grading & Reports.'], 403), null, null];
        }

        $apiKey = trim((string) config('services.gemini.api_key'));
        if ($apiKey === '') {
            return [response()->json(['message' => 'Gemini API key is not configured on the server.'], 500), null, null];
        }

        $model = trim((string) config('services.gemini.model', self::DEFAULT_GEMINI_MODEL));
        if ($model === '') {
            $model = self::DEFAULT_GEMINI_MODEL;
        }

        return [null, $apiKey, $model];
    }

    /**
     * Compute active class average and student positions once per class request.
     */
    private function buildClassMetrics(int $classId, string $term, string $academicYear): array
    {
        $studentIds = DB::table('students')
            ->where('class_id', $classId)
            ->where('status', 'active')
            ->pluck('id');

        if ($studentIds->isEmpty()) {
            return ['class_size' => 0, 'class_average' => null, 'positions' => []];
        }

        $rows = DB::table('grades')
            ->whereIn('student_id', $studentIds)
            ->where('term', $term)
            ->where('academic_year', $academicYear)
            ->selectRaw('student_id, AVG(total_score) as avg_score')
            ->groupBy('student_id')
            ->get();

        $ranked = $rows
            ->filter(fn ($row) => (float) $row->avg_score > 0)
            ->sortByDesc('avg_score')
            ->values();

        $positions = [];
        foreach ($ranked as $idx => $row) {
            $positions[(int) $row->student_id] = $idx + 1;
        }

        $classAverage = $ranked->isNotEmpty()
            ? round((float) $ranked->avg('avg_score'), 1)
            : null;

        return [
            'class_size' => $studentIds->count(),
            'class_average' => $classAverage,
            'positions' => $positions,
        ];
    }

    /**
     * Build rich, bias-free performance and conduct context for one student.
     */
    private function buildStudentEvidence(
        int $studentId,
        string $term,
        string $academicYear,
        string $type,
        ?array $classContext = null,
        ?ReportCardRemark $existingRemark = null,
        bool $includeAttendance = false
    ): array {
        $studentMeta = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->leftJoin('classes', 'students.class_id', '=', 'classes.id')
            ->where('students.id', $studentId)
            ->select('users.full_name', 'classes.name as class_name', 'classes.tier as class_tier')
            ->first();

        $grades = DB::table('grades as g')
            ->join('subjects as s', 'g.subject_id', '=', 's.id')
            ->where('g.student_id', $studentId)
            ->where('g.term', $term)
            ->where('g.academic_year', $academicYear)
            ->orderByDesc('g.total_score')
            ->get(['s.name as subject_name', 'g.ca1', 'g.ca2', 'g.ca3', 'g.ca4', 'g.exam_score', 'g.total_score']);

        $attendance = null;
        $attendanceTotal = 0;
        if ($includeAttendance) {
            $attendance = DB::table('attendance')
                ->where('student_id', $studentId)
                ->selectRaw("COUNT(CASE WHEN status IN ('present', 'late') THEN 1 END) as present")
                ->selectRaw("COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent")
                ->selectRaw("COUNT(CASE WHEN status = 'late' THEN 1 END) as late")
                ->selectRaw('COUNT(*) as total')
                ->first();
            $attendanceTotal = (int) ($attendance->total ?? 0);
        }

        $affectiveRatings = DB::table('student_affective_eval as evaluation')
            ->join('affective_skills as skill', 'evaluation.skill_id', '=', 'skill.id')
            ->where('evaluation.student_id', $studentId)
            ->where('evaluation.term', $term)
            ->where('evaluation.academic_year', $academicYear)
            ->where('evaluation.rating', '>', 0)
            ->get(['skill.name as skill_name', 'evaluation.rating'])
            ->map(fn ($item) => ['area' => $item->skill_name, 'category' => 'character', 'rating' => (int) $item->rating]);

        $psychomotorRatings = DB::table('student_psychomotor_eval as evaluation')
            ->join('psychomotor_skills as skill', 'evaluation.skill_id', '=', 'skill.id')
            ->where('evaluation.student_id', $studentId)
            ->where('evaluation.term', $term)
            ->where('evaluation.academic_year', $academicYear)
            ->where('evaluation.rating', '>', 0)
            ->get(['skill.name as skill_name', 'evaluation.rating'])
            ->map(fn ($item) => ['area' => $item->skill_name, 'category' => 'practical skill', 'rating' => (int) $item->rating]);

        $behaviorAndSkills = $affectiveRatings->merge($psychomotorRatings)->values();

        if ($grades->isEmpty() && $attendanceTotal === 0 && $behaviorAndSkills->isEmpty()) {
            return ['student_id' => $studentId, 'has_enough_data' => false];
        }

        $fullName = trim((string) ($studentMeta->full_name ?? ''));
        $firstName = $fullName !== '' ? explode(' ', $fullName)[0] : null;
        $termAverage = $grades->isEmpty() ? null : round((float) $grades->avg('total_score'), 1);

        $strongestSubjects = $grades
            ->filter(fn ($grade) => (float) $grade->total_score >= 60)
            ->take(2)
            ->map(fn ($grade) => ['name' => $grade->subject_name, 'score' => round((float) $grade->total_score, 1)])
            ->values();
        if ($strongestSubjects->isEmpty() && $grades->isNotEmpty()) {
            $best = $grades->first();
            $strongestSubjects = collect([['name' => $best->subject_name, 'score' => round((float) $best->total_score, 1)]]);
        }

        $needsAttentionSubjects = $grades
            ->filter(fn ($grade) => (float) $grade->total_score < 60)
            ->sortBy('total_score')
            ->take(2)
            ->map(fn ($grade) => ['name' => $grade->subject_name, 'score' => round((float) $grade->total_score, 1)])
            ->values();

        // Analyze CA (40) vs Exam (60) balance across scored subjects.
        $caExamPattern = null;
        if ($grades->isNotEmpty()) {
            $subjectCount = $grades->count();
            $caTotal = $grades->sum(fn ($g) => (float) $g->ca1 + (float) $g->ca2 + (float) $g->ca3 + (float) $g->ca4);
            $examTotal = $grades->sum(fn ($g) => (float) $g->exam_score);
            $caPct = ($caTotal / (40 * $subjectCount)) * 100;
            $examPct = ($examTotal / (60 * $subjectCount)) * 100;
            if ($caPct >= 60 && $examPct < 50) {
                $caExamPattern = 'strong_classwork_lower_exam';
            } elseif ($examPct >= 60 && $caPct < 50) {
                $caExamPattern = 'strong_exam_missed_classwork';
            } elseif ($caTotal > 0 && $examTotal > 0 && abs($caPct - $examPct) <= 12) {
                $caExamPattern = 'balanced_classwork_and_exam';
            }
        }

        // Compute multi-term progression within the same academic year when available.
        $priorAverage = null;
        $termTrend = null;
        if ($termAverage !== null && in_array($term, ['2nd Term', '3rd Term'], true)) {
            $priorTerms = $term === '2nd Term' ? ['1st Term'] : ['1st Term', '2nd Term'];
            $priorAvgRaw = DB::table('grades')
                ->where('student_id', $studentId)
                ->where('academic_year', $academicYear)
                ->whereIn('term', $priorTerms)
                ->avg('total_score');
            if ($priorAvgRaw !== null) {
                $priorAverage = round((float) $priorAvgRaw, 1);
                $diff = $termAverage - $priorAverage;
                $termTrend = $diff >= 3.0 ? 'improved' : ($diff <= -3.0 ? 'dipped' : 'steady');
            }
        }

        $strongHabits = $behaviorAndSkills
            ->filter(fn ($item) => $item['rating'] >= 4)
            ->sortByDesc('rating')
            ->take(4)
            ->pluck('area')
            ->values();
        $habitsToBuild = $behaviorAndSkills
            ->filter(fn ($item) => $item['rating'] <= 2)
            ->sortBy('rating')
            ->take(3)
            ->pluck('area')
            ->values();

        $absentDays = (int) ($attendance->absent ?? 0);
        $lateDays = (int) ($attendance->late ?? 0);
        $attendanceSignal = null;
        if ($includeAttendance && $attendanceTotal > 0) {
            if ($absentDays === 0 && $lateDays <= 1) {
                $attendanceSignal = 'consistent_and_punctual';
            } elseif ($absentDays >= 4 || ($attendanceTotal >= 5 && ($absentDays / $attendanceTotal) >= 0.25)) {
                $attendanceSignal = 'frequent_absences';
            } elseif ($lateDays >= 3) {
                $attendanceSignal = 'needs_better_punctuality';
            } else {
                $attendanceSignal = 'satisfactory';
            }
        }

        $position = $classContext['positions'][$studentId] ?? null;
        $classSize = $classContext['class_size'] ?? 0;
        $classAverage = $classContext['class_average'] ?? null;
        $standingHint = null;
        if ($position !== null && $position <= 3 && $classSize >= 3) {
            $standingHint = "Top {$position} in class of {$classSize}";
        } elseif ($termAverage !== null && $classAverage !== null && $termAverage >= ($classAverage + 5)) {
            $standingHint = 'Clearly above class average';
        } elseif ($termAverage !== null && $termAverage < 40) {
            $standingHint = 'Needs extra support at school and home';
        }

        $remarkRow = $existingRemark ?: ReportCardRemark::where('student_id', $studentId)
            ->where('term', $term)
            ->where('academic_year', $academicYear)
            ->first();

        $existingTeacherRemark = $remarkRow ? trim((string) $remarkRow->class_teacher_remark) : '';
        $existingPrincipalRemark = $remarkRow ? trim((string) $remarkRow->principal_remark) : '';

        $summary = [
            'student_id' => $studentId,
            'student_first_name' => $firstName,
            'class_name' => $studentMeta->class_name ?? null,
            'class_tier' => $studentMeta->class_tier ?? null,
            'term' => $term,
            'academic_year' => $academicYear,
            'performance_band' => $this->resolvePerformanceBand($termAverage),
            'term_average' => $termAverage,
            'class_average' => $classAverage,
            'standing_hint' => $standingHint,
            'subjects_passed' => $grades->filter(fn ($g) => (float) $g->total_score >= 40)->count(),
            'subjects_count' => $grades->count(),
            'strongest_subjects' => $strongestSubjects,
            'needs_attention_subjects' => $needsAttentionSubjects,
            'ca_vs_exam_pattern' => $caExamPattern,
            'prior_term_average' => $priorAverage,
            'term_trend' => $termTrend,
            'strong_habits' => $strongHabits,
            'habits_to_build' => $habitsToBuild,
            'angle_hint' => self::ANGLE_HINTS[$studentId % count(self::ANGLE_HINTS)],
        ];

        if ($attendanceSignal !== null) {
            $summary['attendance_signal'] = $attendanceSignal;
            $summary['attendance_days'] = [
                'present_or_late' => (int) ($attendance->present ?? 0),
                'absent' => $absentDays,
                'late' => $lateDays,
                'recorded_days' => $attendanceTotal,
            ];
        }

        if ($type === 'principal' && $existingTeacherRemark !== '') {
            $summary['existing_teacher_remark'] = $existingTeacherRemark;
        }
        if ($type === 'teacher' && $existingPrincipalRemark !== '') {
            $summary['existing_principal_remark'] = $existingPrincipalRemark;
        }

        return [
            'student_id' => $studentId,
            'has_enough_data' => true,
            'summary' => $summary,
        ];
    }

    private function resolvePerformanceBand(?float $average): ?string
    {
        if ($average === null) {
            return null;
        }
        if ($average >= 75) {
            return 'Excellent';
        }
        if ($average >= 60) {
            return 'Very Good';
        }
        if ($average >= 50) {
            return 'Good';
        }
        if ($average >= 40) {
            return 'Pass';
        }

        return 'Needs Support';
    }

    private function buildRoleInstructions(string $type, bool $hasCounterpart): string
    {
        $common = 'Write in polished, formal academic report-card English suitable for an official school transcript (dignified, articulate third-person tone; avoid slang, contractions, or casual exclamations). ';
        $common .= 'Write 1 to 2 concise formal sentences (about 18 to 30 words total). Refer to the student by first name when provided. ';
        $common .= 'Mention attendance only if attendance_signal/attendance_days appears in the evidence and adds meaningful context; otherwise omit attendance completely. ';
        $common .= 'Never fabricate scores or traits, never compare classmates negatively, never demean the student, and never criticize a student whose scores are uniformly strong (>= 60). ';
        $common .= 'Follow each student\'s angle_hint so remarks remain varied across the class. ';

        if ($type === 'teacher') {
            $role = 'You are the Form Master (Class Teacher) composing an official end-of-term classroom assessment. ';
            $role .= 'Highlight specific academic strengths (strongest_subjects, ca_vs_exam_pattern, strong_habits, and optional attendance_signal if provided) and offer one constructive academic recommendation ONLY if needs_attention_subjects, habits_to_build, or attendance concerns exist. ';
            if ($hasCounterpart) {
                $role .= 'If existing_principal_remark is provided, keep your remarks centred on classroom performance and conduct so you do not duplicate the Principal. ';
            }

            return $role.$common;
        }

        $role = 'You are the School Principal composing a formal executive assessment for parents and guardians. ';
        $role .= 'Address the student\'s overall academic standing (performance_band, standing_hint, term_trend, or 3rd Term promotion readiness), character, and institutional commendation or guidance—NOT a subject-by-subject breakdown. ';
        if ($hasCounterpart) {
            $role .= 'IMPORTANT: Where existing_teacher_remark is shown, do NOT copy, paraphrase, or repeat the same subjects or wording used by the Form Master; provide a distinct leadership perspective. ';
        }

        return $role.$common;
    }

    private function requestSingleGeminiRemark(array $evidence, string $type, string $apiKey, string $model): array
    {
        $summary = $evidence['summary'];
        $hasCounterpart = ! empty($summary['existing_teacher_remark']) || ! empty($summary['existing_principal_remark']);
        $prompt = $this->buildRoleInstructions($type, $hasCounterpart);
        $prompt .= 'Return ONLY the final remark text with no quotes or labels. Evidence: ';
        $prompt .= json_encode($summary, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        try {
            $response = Http::timeout(25)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->post('https://generativelanguage.googleapis.com/v1beta/models/'.$model.':generateContent', [
                    'contents' => [
                        ['parts' => [['text' => $prompt]]],
                    ],
                    'generationConfig' => [
                        'temperature' => 0.75,
                        'maxOutputTokens' => 110,
                    ],
                ]);

            if ($response->successful()) {
                $generatedText = $this->cleanRemarkText($response->json()['candidates'][0]['content']['parts'][0]['text'] ?? '');
                if ($generatedText === '') {
                    return [
                        'status' => 'error',
                        'http_status' => 502,
                        'message' => 'Gemini returned an empty remark. Please try again.',
                    ];
                }

                return [
                    'status' => 'generated',
                    'text' => $generatedText,
                ];
            }

            return $this->mapGeminiError($response, $model, (int) $evidence['student_id']);
        } catch (\Throwable $exception) {
            report($exception);

            return [
                'status' => 'error',
                'http_status' => 502,
                'message' => 'An error occurred during AI generation. Please try again later.',
            ];
        }
    }

    private function requestBatchGeminiRemarks(array $chunk, string $type, string $apiKey, string $model): array
    {
        $summaries = array_map(fn ($item) => $item['summary'], $chunk);
        $hasCounterpart = collect($summaries)->contains(fn ($s) => ! empty($s['existing_teacher_remark']) || ! empty($s['existing_principal_remark']));

        $prompt = $this->buildRoleInstructions($type, $hasCounterpart);
        $prompt .= 'All students below belong to the same class. Make every remark distinct: NO two remarks may start with the same 3 words or follow the exact same sentence template. ';
        $prompt .= 'Return ONLY valid JSON shaped exactly as {"remarks":{"<student_id>":"<remark text>"}} for every student_id in Students. Students: ';
        $prompt .= json_encode($summaries, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        try {
            $response = Http::timeout(35)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->post('https://generativelanguage.googleapis.com/v1beta/models/'.$model.':generateContent', [
                    'contents' => [
                        ['parts' => [['text' => $prompt]]],
                    ],
                    'generationConfig' => [
                        'temperature' => 0.8,
                        'maxOutputTokens' => (110 * count($chunk)) + 140,
                        'responseMimeType' => 'application/json',
                    ],
                ]);

            if (! $response->successful()) {
                $mapped = $this->mapGeminiError($response, $model, (int) $chunk[0]['student_id']);
                if (! empty($mapped['stop_batch'])) {
                    return ['status' => 'fatal_error', 'message' => $mapped['message']];
                }

                return ['status' => 'fallback', 'remarks' => []];
            }

            $rawText = (string) ($response->json()['candidates'][0]['content']['parts'][0]['text'] ?? '');
            $parsed = $this->parseBatchJsonRemarks($rawText);

            return ['status' => 'ok', 'remarks' => $parsed];
        } catch (\Throwable $exception) {
            Log::warning('Gemini batch remark request fell back to single mode', ['error' => $exception->getMessage()]);

            return ['status' => 'fallback', 'remarks' => []];
        }
    }

    private function parseBatchJsonRemarks(string $rawText): array
    {
        $trimmed = trim($rawText);
        if (preg_match('/```(?:json)?\s*(\{.*\})\s*```/s', $trimmed, $matches)) {
            $trimmed = $matches[1];
        }

        $decoded = json_decode($trimmed, true);
        if (! is_array($decoded)) {
            return [];
        }

        $map = isset($decoded['remarks']) && is_array($decoded['remarks']) ? $decoded['remarks'] : $decoded;
        $cleaned = [];
        foreach ($map as $key => $val) {
            if (! is_string($val)) {
                continue;
            }
            $text = $this->cleanRemarkText($val);
            if ($text !== '') {
                $cleaned[(string) $key] = $text;
            }
        }

        return $cleaned;
    }

    private function cleanRemarkText(string $text): string
    {
        $trimmed = trim($text);

        return trim($trimmed, "\"' \t\n\r\0\x0B");
    }

    private function mapGeminiError($response, string $model, int $studentId): array
    {
        $status = $response->status();
        $apiMessage = data_get($response->json(), 'error.message');
        Log::warning('Gemini remark generation failed', [
            'status' => $status,
            'model' => $model,
            'student_id' => $studentId,
            'error' => $apiMessage,
        ]);

        return [
            'status' => 'error',
            'http_status' => 502,
            'stop_batch' => in_array($status, [400, 401, 402, 403, 404, 429], true),
            'message' => $apiMessage
                ? "Gemini API error ({$status}): {$apiMessage}"
                : "Gemini returned HTTP {$status}. Please verify your API key and model.",
        ];
    }

    private function persistGeneratedRemark(
        int $studentId,
        string $term,
        string $academicYear,
        string $type,
        string $generatedText
    ): ReportCardRemark {
        $remark = ReportCardRemark::firstOrNew([
            'student_id' => $studentId,
            'term' => $term,
            'academic_year' => $academicYear,
        ]);

        if ($type === 'teacher') {
            $remark->class_teacher_remark = $generatedText;
        } else {
            $remark->principal_remark = $generatedText;
        }
        $remark->is_ai_generated = true;
        $remark->save();

        return $remark;
    }
}
