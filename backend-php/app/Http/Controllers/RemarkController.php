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
    private const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';

    /**
     * Get remarks for a student for a specific term and year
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
        ]);

        $user = $this->authenticatedUser();
        $classId = DB::table('students')->where('id', $validated['student_id'])->value('class_id');
        $allowedTeacher = $user && $user->role === 'teacher' && $classId && $this->teacherIsFormMaster($classId) && $validated['type'] === 'teacher';
        abort_unless($user && ($user->role === 'admin' || $allowedTeacher), 403);

        [$configError, $apiKey, $model] = $this->resolveAiConfig();
        if ($configError) {
            return $configError;
        }

        $result = $this->generateRemarkForStudent(
            (int) $validated['student_id'],
            $validated['term'],
            $validated['academic_year'],
            $validated['type'],
            $apiKey,
            $model
        );

        if ($result['status'] !== 'generated') {
            return response()->json(['message' => $result['message']], $result['http_status'] ?? 502);
        }

        return response()->json([
            'message' => 'Remark generated successfully',
            'remark' => $result['remark'],
        ]);
    }

    /**
     * Generate missing AI remarks for all active students in a class.
     */
    public function generateBulkAIRemarks(Request $request)
    {
        $validated = $request->validate([
            'class_id' => 'required|exists:classes,id',
            'term' => 'required|string',
            'academic_year' => 'required|string',
            'type' => 'required|in:teacher,principal',
            'overwrite' => 'sometimes|boolean',
        ]);

        $user = $this->authenticatedUser();
        $allowedTeacher = $user && $user->role === 'teacher' && $this->teacherIsFormMaster((int) $validated['class_id']) && $validated['type'] === 'teacher';
        abort_unless($user && ($user->role === 'admin' || $allowedTeacher), 403);

        [$configError, $apiKey, $model] = $this->resolveAiConfig();
        if ($configError) {
            return $configError;
        }

        if (function_exists('set_time_limit')) {
            @set_time_limit(120);
        }

        $overwrite = (bool) ($validated['overwrite'] ?? false);
        $remarkField = $validated['type'] === 'teacher' ? 'class_teacher_remark' : 'principal_remark';

        $studentIds = DB::table('students')
            ->where('class_id', $validated['class_id'])
            ->where('status', 'active')
            ->orderBy('id')
            ->pluck('id');

        $existingRemarks = ReportCardRemark::whereIn('student_id', $studentIds)
            ->where('term', $validated['term'])
            ->where('academic_year', $validated['academic_year'])
            ->get()
            ->keyBy('student_id');

        $generated = 0;
        $skipped = 0;
        $insufficientData = 0;
        $failed = 0;
        $lastError = null;
        $remarksByStudent = [];

        foreach ($studentIds as $studentId) {
            $existing = $existingRemarks->get($studentId);
            if (! $overwrite && $existing && trim((string) $existing->{$remarkField}) !== '') {
                $skipped++;
                $remarksByStudent[(string) $studentId] = $existing;
                continue;
            }

            $result = $this->generateRemarkForStudent(
                (int) $studentId,
                $validated['term'],
                $validated['academic_year'],
                $validated['type'],
                $apiKey,
                $model
            );

            if ($result['status'] === 'generated') {
                $generated++;
                $remarksByStudent[(string) $studentId] = $result['remark'];
            } elseif ($result['status'] === 'insufficient_data') {
                $insufficientData++;
            } else {
                $failed++;
                $lastError = $result['message'];
                if (! empty($result['stop_batch'])) {
                    break;
                }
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
        if ($model === '' || $model === 'gemini-3.5-flash-lite') {
            $model = self::DEFAULT_GEMINI_MODEL;
        }

        return [null, $apiKey, $model];
    }

    private function generateRemarkForStudent(
        int $studentId,
        string $term,
        string $academicYear,
        string $type,
        string $apiKey,
        string $model
    ): array {
        $studentMeta = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->leftJoin('classes', 'students.class_id', '=', 'classes.id')
            ->where('students.id', $studentId)
            ->select('users.full_name', 'classes.name as class_name')
            ->first();

        $grades = DB::table('grades as g')
            ->join('subjects as s', 'g.subject_id', '=', 's.id')
            ->where('g.student_id', $studentId)
            ->where('g.term', $term)
            ->where('g.academic_year', $academicYear)
            ->orderByDesc('g.total_score')
            ->get(['s.name as subject_name', 'g.total_score']);

        $attendance = DB::table('attendance')
            ->where('student_id', $studentId)
            ->selectRaw("COUNT(CASE WHEN status IN ('present', 'late') THEN 1 END) as present")
            ->selectRaw("COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent")
            ->selectRaw("COUNT(CASE WHEN status = 'late' THEN 1 END) as late")
            ->selectRaw('COUNT(*) as total')
            ->first();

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

        if ($grades->isEmpty() && (int) ($attendance->total ?? 0) === 0 && $behaviorAndSkills->isEmpty()) {
            return [
                'status' => 'insufficient_data',
                'http_status' => 422,
                'message' => 'There is not enough recorded student performance to generate a remark.',
            ];
        }

        $fullName = trim((string) ($studentMeta->full_name ?? ''));
        $firstName = $fullName !== '' ? explode(' ', $fullName)[0] : null;
        $topSubject = $grades->first();
        $lowestSubject = $grades->last();

        $performanceSummary = [
            'student_first_name' => $firstName,
            'class_name' => $studentMeta->class_name ?? null,
            'term' => $term,
            'academic_year' => $academicYear,
            'subjects' => $grades->map(fn ($grade) => [
                'name' => $grade->subject_name,
                'score' => round((float) $grade->total_score, 1),
            ])->values(),
            'strongest_subject' => $topSubject ? ['name' => $topSubject->subject_name, 'score' => round((float) $topSubject->total_score, 1)] : null,
            'lowest_subject' => ($lowestSubject && $grades->count() > 1) ? ['name' => $lowestSubject->subject_name, 'score' => round((float) $lowestSubject->total_score, 1)] : null,
            'term_average' => $grades->isEmpty() ? null : round((float) $grades->avg('total_score'), 1),
            'attendance' => [
                'present_or_late' => (int) ($attendance->present ?? 0),
                'absent' => (int) ($attendance->absent ?? 0),
                'late' => (int) ($attendance->late ?? 0),
                'recorded_days' => (int) ($attendance->total ?? 0),
            ],
            'behavior_and_skills' => $behaviorAndSkills,
        ];

        $remarkRole = $type === 'teacher' ? 'Form Master' : 'Principal';
        $prompt = 'Write one distinct, natural, professional report-card remark in 1 or 2 short sentences for the '.$remarkRole.'. ';
        $prompt .= 'Address or reference the student by their first name when provided and cite at least one specific verified subject, score trend, attendance record, or behavioral strength from the evidence, plus one constructive next step when supported. ';
        $prompt .= 'Avoid generic boilerplate phrases like "Keep it up" alone. Do not invent facts, diagnose, compare the student to classmates, or shame the student. Return only the remark text. Evidence: ';
        $prompt .= json_encode($performanceSummary, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

        try {
            $response = Http::timeout(25)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->post('https://generativelanguage.googleapis.com/v1beta/models/'.$model.':generateContent', [
                    'contents' => [
                        ['parts' => [['text' => $prompt]]],
                    ],
                    'generationConfig' => [
                        'temperature' => 0.65,
                        'maxOutputTokens' => 140,
                    ],
                ]);

            if ($response->successful()) {
                $data = $response->json();
                $generatedText = trim($data['candidates'][0]['content']['parts'][0]['text'] ?? '');
                if ($generatedText === '') {
                    return [
                        'status' => 'error',
                        'http_status' => 502,
                        'message' => 'Gemini returned an empty remark. Please try again.',
                    ];
                }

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

                return [
                    'status' => 'generated',
                    'remark' => $remark,
                ];
            }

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
                'stop_batch' => in_array($status, [400, 401, 403, 404, 429], true),
                'message' => $apiMessage
                    ? "Gemini API error ({$status}): {$apiMessage}"
                    : "Gemini returned HTTP {$status}. Please verify your API key and model.",
            ];
        } catch (\Throwable $exception) {
            report($exception);

            return [
                'status' => 'error',
                'http_status' => 502,
                'message' => 'An error occurred during AI generation. Please try again later.',
            ];
        }
    }
}
