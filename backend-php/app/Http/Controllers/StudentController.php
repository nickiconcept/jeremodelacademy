<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Services\SchoolMailer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class StudentController extends Controller
{
    public function index(Request $request)
    {
        $user = $this->authenticatedUser();
        abort_unless($user && in_array($user->role, ['admin', 'teacher'], true), 403);

        $includePhotos = $request->boolean('include_photos');
        $hasPhotoExpr = DB::raw("CASE WHEN users.passport_photo IS NOT NULL AND users.passport_photo != '' THEN 1 ELSE 0 END as has_passport_photo");

        $query = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->leftJoin('classes', 'students.class_id', '=', 'classes.id')
            ->orderBy('classes.name')
            ->orderBy('users.full_name');

        if ($user->role === 'admin') {
            $columns = ['students.*', 'users.full_name', 'users.username', 'classes.name as class_name', $hasPhotoExpr];
            if (Schema::hasColumn('users', 'must_change_password')) {
                $columns[] = 'users.must_change_password';
            }
            if ($includePhotos) {
                $columns[] = 'users.passport_photo';
            }
            $query->select($columns);
        } else {
            $columns = [
                'students.id', 'students.class_id', 'students.admission_number', 'students.date_of_birth',
                'students.sex', 'students.status', 'users.full_name', 'users.username',
                'classes.name as class_name', $hasPhotoExpr,
            ];
            if ($includePhotos) {
                $columns[] = 'users.passport_photo';
            }
            $query->select($columns);
            $formClassIds = DB::table('classes')->where('form_master_id', $user->id)->pluck('id');
            $subjectClassIds = DB::table('class_subjects')->where('teacher_id', $user->id)->pluck('class_id');
            $query->whereIn('students.class_id', $formClassIds->merge($subjectClassIds)->unique());
        }

        // Convert to plain array before JSON encoding to avoid Laravel Collection memory duplication.
        $students = $query->get()->values()->all();

        return response()->json($students);
    }

    public function photos(Request $request)
    {
        $user = $this->authenticatedUser();
        abort_unless($user && in_array($user->role, ['admin', 'teacher'], true), 403);

        $ids = collect(explode(',', (string) $request->query('ids', '')))
            ->map(fn ($id) => (int) trim($id))
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->take(50)
            ->values()
            ->all();

        if (empty($ids)) {
            return response()->json((object) []);
        }

        $query = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->whereIn('students.id', $ids)
            ->whereNotNull('users.passport_photo')
            ->where('users.passport_photo', '!=', '');

        if ($user->role === 'teacher') {
            $formClassIds = DB::table('classes')->where('form_master_id', $user->id)->pluck('id');
            $subjectClassIds = DB::table('class_subjects')->where('teacher_id', $user->id)->pluck('class_id');
            $query->whereIn('students.class_id', $formClassIds->merge($subjectClassIds)->unique());
        }

        $photos = $query->pluck('users.passport_photo', 'students.id')->all();

        return response()->json((object) $photos);
    }

    public function show($id)
    {
        $user = $this->authenticatedUser();
        abort_unless(
            $user && (
                $user->role === 'admin'
                || ($user->role === 'student' && (string) $user->id === (string) $id)
                || ($user->role === 'teacher' && $this->teacherIsFormMasterForStudent($user->id, $id))
            ),
            403,
            'You are not authorized to access this student.'
        );

        $student = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->leftJoin('classes', 'students.class_id', '=', 'classes.id')
            ->select('students.*', 'users.full_name', 'users.username', 'users.passport_photo', 'classes.name as class_name', 'classes.tier')
            ->where('students.id', $id)
            ->first();

        if (! $student) {
            return response()->json(['error' => 'Student not found'], 404);
        }

        return response()->json($student);
    }

    public function graduated()
    {
        $this->requireAdmin();

        $students = DB::table('students')
            ->join('users', 'students.id', '=', 'users.id')
            ->select('students.*', 'users.full_name', 'users.username')
            ->where('students.status', 'graduated')
            ->orderBy('users.full_name')
            ->get();

        return response()->json($students);
    }

    public function transition(Request $request)
    {
        $this->requireAdmin();

        $student_ids = $request->input('student_ids');
        $target_class_id = $request->input('target_class_id');

        if (! $student_ids || ! is_array($student_ids) || empty($student_ids)) {
            return response()->json(['error' => 'No students selected for transition.'], 400);
        }

        if (! $target_class_id) {
            return response()->json(['error' => 'Target class is required.'], 400);
        }

        DB::table('students')
            ->whereIn('id', $student_ids)
            ->update([
                'status' => 'active',
                'class_id' => $target_class_id,
            ]);

        return response()->json(['message' => 'Successfully transitioned '.count($student_ids).' students.']);
    }

    public function store(Request $request)
    {
        $user = auth('api')->user();
        if ($user->role !== 'admin') {
            $settings = DB::table('system_settings')->latest('id')->first();
            $perms = $user->permissions ?? [];
            if ((! $settings || ! $settings->allow_fm_register_student) && ! in_array('can_register_students', $perms)) {
                return response()->json(['error' => 'Permission denied: Only Admins or permitted Form Masters can register students.'], 403);
            }

            $classId = $request->input('class_id');
            abort_unless($classId && $this->teacherIsFormMaster($classId), 403, 'You may only register students in your assigned form class.');
        }

        $request->validate([
            'full_name' => 'required|string|max:255',
            'parent_email' => 'nullable|email|max:255',
            'class_id' => 'nullable|integer|exists:classes,id',
            'offline_debt_amount' => 'nullable|numeric|min:0',
        ]);

        $dob = $request->input('date_of_birth');
        $parentPhone = $request->input('parent_phone');

        if ($dob && $parentPhone) {
            $duplicate = DB::table('students')
                ->where('date_of_birth', $dob)
                ->where('parent_phone', $parentPhone)
                ->first();

            if ($duplicate) {
                return response()->json(['error' => 'Duplicate Registration: A student with this Date of Birth and Parent Phone Number already exists.'], 400);
            }
        }

        $duplicateName = DB::table('users')
            ->where('full_name', $request->input('full_name'))
            ->where('role', 'student')
            ->first();

        if ($duplicateName) {
            return response()->json(['error' => 'Duplicate Registration: A student with this Full Name already exists.'], 400);
        }

        try {
            DB::beginTransaction();

            $sequence = DB::table('student_admission_sequence')->where('id', 1)->lockForUpdate()->first();
            $admission_number = strtoupper(trim((string) $request->input('custom_admission_number')));
            if (! $admission_number) {
                $year = date('Y');
                $nextValue = $sequence->last_number;
                do {
                    $nextValue++;
                    $nextSeq = str_pad($nextValue, 4, '0', STR_PAD_LEFT);
                    $admission_number = "JMA/{$year}/{$nextSeq}";
                } while (DB::table('users')->where('username', $admission_number)->exists()
                    || DB::table('students')->where('admission_number', $admission_number)->exists());
                DB::table('student_admission_sequence')->where('id', 1)->update(['last_number' => $nextValue]);
            } elseif (DB::table('users')->where('username', $admission_number)->exists()
                || DB::table('students')->where('admission_number', $admission_number)->exists()) {
                DB::rollBack();

                return response()->json(['error' => 'This admission number is already in use. Enter a different number or leave it blank to generate one.'], 400);
            } elseif (preg_match('/^JMA\/\d{4}\/(\d+)$/', $admission_number, $matches)) {
                DB::table('student_admission_sequence')->where('id', 1)->update([
                    'last_number' => max($sequence->last_number, (int) $matches[1]),
                ]);
            }

            $username = strtoupper($admission_number);
            $password_hash = bcrypt($admission_number);

            $userId = DB::table('users')->insertGetId([
                'username' => $username,
                'password_hash' => $password_hash,
                'must_change_password' => true,
                'full_name' => $request->input('full_name'),
                'role' => 'student',
                'passport_photo' => $request->input('passport_photo'),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('students')->insert([
                'id' => $userId,
                'class_id' => $request->input('class_id'),
                'admission_number' => $admission_number,
                'date_of_birth' => $request->input('date_of_birth'),
                'class_of_entry' => $request->input('class_of_entry'),
                'term_year_of_entry' => $request->input('term_year_of_entry'),
                'last_school_attended' => $request->input('last_school_attended'),
                'address_residence' => $request->input('address_residence'),
                'sex' => $request->input('sex'),
                'religion' => $request->input('religion'),
                'local_government' => $request->input('local_government'),
                'state_of_origin' => $request->input('state_of_origin'),
                'handicapped' => $request->input('handicapped', 0),
                'handicap_details' => $request->input('handicap_details'),
                'parent_name' => $request->input('parent_name'),
                'parent_email' => $request->input('parent_email'),
                'parent_address' => $request->input('parent_address'),
                'parent_phone' => $request->input('parent_phone'),
                'undertaking_signed' => 1,
            ]);

            $offline_debt = $request->input('offline_debt_amount');
            if ($offline_debt && is_numeric($offline_debt) && $offline_debt > 0) {
                $fullName = $request->input('full_name');
                $admNo = $request->input('admission_number');
                $debtTitle = $fullName.' - '.$admNo.' - School Fee';

                DB::table('fee_invoices')->insert([
                    'student_id' => $userId,
                    'title' => $debtTitle,
                    'category' => 'Outstanding Debt',
                    'amount_due' => $offline_debt,
                    'amount_paid' => 0,
                    'status' => 'unpaid',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $class_id = $request->input('class_id');
            if ($class_id) {
                $classData = DB::table('classes')->where('id', $class_id)->first();
                if ($classData && $classData->tier) {
                    $settings = DB::table('system_settings')->orderByDesc('id')->first();
                    $termLabel = ($settings && $settings->active_term && $settings->active_session)
                        ? "{$settings->active_term} {$settings->active_session}"
                        : '';

                    $feeStructures = DB::table('fee_structures')->where('tier', $classData->tier)->get();
                    foreach ($feeStructures as $fee) {
                        $title = $termLabel
                            ? "{$fee->title} - {$classData->name} - {$termLabel}"
                            : "{$fee->title} - {$classData->name}";

                        DB::table('fee_invoices')->insert([
                            'student_id' => $userId,
                            'title' => $title,
                            'category' => $fee->category,
                            'term' => $settings?->active_term,
                            'academic_year' => $settings?->active_session,
                            'amount_due' => $fee->amount,
                            'amount_paid' => 0,
                            'status' => 'unpaid',
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    }
                }
            }

            DB::commit();

            $parentEmail = $request->input('parent_email');
            app(SchoolMailer::class)->studentRegistered($parentEmail, $request->input('full_name'), $admission_number);

            // Log the registration
            ActivityLog::log(
                'create_student',
                'students',
                "Student '{$request->input('full_name')}' registered (Admission: {$admission_number})",
                ['target_type' => 'student', 'target_id' => $userId, 'target_name' => $request->input('full_name')]
            );

            return response()->json([
                'message' => 'Student registered successfully',
                'admission_number' => $admission_number,
                'studentId' => $userId,
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();
            if (str_contains($e->getMessage(), 'Duplicate entry') && (str_contains($e->getMessage(), 'username') || str_contains($e->getMessage(), 'admission_number'))) {
                return response()->json(['error' => 'This admission number is already in use. Please try again or choose a different admission number.'], 400);
            }
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function update(Request $request, $id)
    {
        $user = auth('api')->user();
        if ($user->role !== 'admin') {
            $settings = DB::table('system_settings')->latest('id')->first();
            $perms = $user->permissions ?? [];
            if ((! $settings || ! $settings->allow_fm_edit_student) && ! in_array('can_edit_students', $perms)) {
                return response()->json(['error' => 'Permission denied: Only Admins or permitted Form Masters can edit students.'], 403);
            }

            abort_unless($this->teacherIsFormMasterForStudent($user->id, $id), 403, 'You may only edit students in your assigned form class.');
        }

        $validated = $request->validate([
            'full_name' => 'sometimes|required|string|max:255',
            'parent_email' => 'nullable|email|max:255',
            'class_id' => 'nullable|integer|exists:classes,id',
            'offline_debt_amount' => 'nullable|numeric|min:0',
        ]);

        if ($user->role !== 'admin' && array_key_exists('class_id', $validated)) {
            abort_unless($this->teacherIsFormMaster($validated['class_id']), 403, 'You may not move students to a different class.');
        }

        try {
            DB::beginTransaction();

            $existingUser = DB::table('users')->where('id', $id)->first();
            DB::table('users')->where('id', $id)->update([
                'full_name' => $request->input('full_name', $existingUser?->full_name),
                'passport_photo' => $request->input('passport_photo') ?: DB::raw('passport_photo'),
                'updated_at' => now(),
            ]);

            $studentData = [
                'class_id' => $request->input('class_id'),
                'date_of_birth' => $request->input('date_of_birth'),
                'class_of_entry' => $request->input('class_of_entry'),
                'term_year_of_entry' => $request->input('term_year_of_entry'),
                'last_school_attended' => $request->input('last_school_attended'),
                'address_residence' => $request->input('address_residence'),
                'sex' => $request->input('sex'),
                'religion' => $request->input('religion'),
                'local_government' => $request->input('local_government'),
                'state_of_origin' => $request->input('state_of_origin'),
                'handicapped' => $request->input('handicapped', 0),
                'handicap_details' => $request->input('handicap_details'),
                'parent_name' => $request->input('parent_name'),
                'parent_email' => $request->input('parent_email'),
                'parent_address' => $request->input('parent_address'),
                'parent_phone' => $request->input('parent_phone'),
            ];

            $studentData = array_intersect_key($studentData, $request->all());

            if ($request->has('custom_admission_number') && ! empty($request->input('custom_admission_number'))) {
                $studentData['admission_number'] = $request->input('custom_admission_number');
            }

            DB::table('students')->where('id', $id)->update($studentData);

            DB::commit();

            return response()->json(['message' => 'Student updated successfully']);

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function averages(Request $request)
    {
        $this->requireAdmin();

        $year = $request->query('year');
        try {
            $averages = DB::table('grades')
                ->select('student_id', DB::raw('AVG(total_score) as average'))
                ->where('academic_year', $year)
                ->groupBy('student_id')
                ->get();

            return response()->json($averages);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    private function getValidTargets($sourceName)
    {
        if (stripos($sourceName, 'Graduate') !== false) {
            return [];
        }
        $targetNames = [];
        $isGraduating = false;

        if ($sourceName === 'Nursery 1') {
            $targetNames = ['Nursery 2'];
        }
        if ($sourceName === 'Nursery 2') {
            $targetNames = ['Nursery 3'];
        }
        if ($sourceName === 'Nursery 3') {
            $targetNames = ['Nursery Graduates Waiting Room'];
        }

        if ($sourceName === 'Primary 1') {
            $targetNames = ['Primary 2'];
        }
        if ($sourceName === 'Primary 2') {
            $targetNames = ['Primary 3'];
        }
        if ($sourceName === 'Primary 3') {
            $targetNames = ['Primary 4'];
        }
        if ($sourceName === 'Primary 4') {
            $targetNames = ['Primary 5'];
        }
        if ($sourceName === 'Primary 5') {
            $targetNames = ['Primary Graduates Waiting Room'];
        }

        if ($sourceName === 'JSS 1A') {
            $targetNames = ['JSS 2A'];
        }
        if ($sourceName === 'JSS 1B') {
            $targetNames = ['JSS 2B'];
        }
        if ($sourceName === 'JSS 2A') {
            $targetNames = ['JSS 3A'];
        }
        if ($sourceName === 'JSS 2B') {
            $targetNames = ['JSS 3B'];
        }
        if ($sourceName === 'JSS 3A' || $sourceName === 'JSS 3B') {
            $targetNames = ['JSS Graduates Waiting Room'];
        }

        if ($sourceName === 'SSS 1A' || $sourceName === 'SSS 1B') {
            $targetNames = ['SSS 2A', 'SSS 2B', 'SSS 2C'];
        }
        if ($sourceName === 'SSS 2A') {
            $targetNames = ['SSS 3A'];
        }
        if ($sourceName === 'SSS 2B') {
            $targetNames = ['SSS 3B'];
        }
        if ($sourceName === 'SSS 2C') {
            $targetNames = ['SSS 3C'];
        }
        if ($sourceName === 'SSS 3A' || $sourceName === 'SSS 3B' || $sourceName === 'SSS 3C') {
            $isGraduating = true;
        }

        return ['names' => $targetNames, 'isGraduating' => $isGraduating];
    }

    public function promoteBulk(Request $request)
    {
        $this->requireAdmin();

        $source_class_id = $request->input('source_class_id');
        $target_class_id = $request->input('target_class_id');
        $selected_student_ids = $request->input('selected_student_ids');

        try {
            DB::beginTransaction();
            if ($source_class_id) {
                $sourceClass = DB::table('classes')->where('id', $source_class_id)->first();
                if ($sourceClass) {
                    if (stripos($sourceClass->name, 'Graduate') !== false) {
                        return response()->json(['error' => 'Backend Validation Error: Cannot promote students from a Graduate Waiting Room.'], 400);
                    }

                    // Validation: Prevent reverse promotion
                    $validTargetsData = $this->getValidTargets($sourceClass->name);
                    $isValid = false;

                    if ($target_class_id === 'graduate' && $validTargetsData['isGraduating']) {
                        $isValid = true;
                    } elseif ($target_class_id !== 'graduate') {
                        if (is_string($target_class_id) && stripos($target_class_id, 'Waiting Room') !== false) {
                            $targetClass = DB::table('classes')->where('name', $target_class_id)->first();
                            if ($targetClass) {
                                $target_class_id = $targetClass->id;
                            }
                        } else {
                            $targetClass = DB::table('classes')->where('id', $target_class_id)->first();
                        }
                        if ($targetClass && in_array($targetClass->name, $validTargetsData['names'])) {
                            $isValid = true;
                        }
                    }

                    if (! $isValid) {
                        return response()->json(['error' => 'Backend Validation Error: Invalid target class. Reverse promotions are not allowed.'], 400);
                    }
                }
            }
            $settings = DB::table('system_settings')->latest('id')->first();
            $activeSession = $settings ? $settings->active_session : '';

            $studentIdsToPromote = [];
            if (is_array($selected_student_ids) && count($selected_student_ids) > 0) {
                $studentIdsToPromote = $selected_student_ids;
            } elseif ($source_class_id) {
                $students = DB::table('students')->where('class_id', $source_class_id)->pluck('id')->toArray();
                $studentIdsToPromote = $students;
            }

            if (count($studentIdsToPromote) === 0) {
                return response()->json(['error' => 'No students selected for promotion.'], 400);
            }

            foreach ($studentIdsToPromote as $studId) {
                if ($target_class_id === 'graduate') {
                    DB::table('students')->where('id', $studId)->update([
                        'status' => 'graduated',
                        'class_id' => null,
                    ]);
                } else {
                    DB::table('students')->where('id', $studId)->update([
                        'class_id' => $target_class_id,
                    ]);
                }
            }

            if ($source_class_id) {
                DB::table('promoted_classes')->updateOrInsert(
                    ['class_id' => $source_class_id, 'session_name' => $activeSession],
                    ['class_id' => $source_class_id, 'session_name' => $activeSession]
                );
            }

            DB::commit();

            return response()->json(['message' => 'Successfully updated '.count($studentIdsToPromote)." students' class status."]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function promoteIndividual(Request $request)
    {
        $this->requireAdmin();

        $student_id = $request->input('student_id');
        $target_class_id = $request->input('target_class_id');
        $status = $request->input('status', 'active');

        try {
            $student = DB::table('students')->where('id', $student_id)->first();
            if ($student && $student->class_id) {
                $sourceClass = DB::table('classes')->where('id', $student->class_id)->first();
                if ($sourceClass) {
                    $validTargetsData = $this->getValidTargets($sourceClass->name);
                    $isValid = false;

                    if ($target_class_id === 'graduate' && $validTargetsData['isGraduating']) {
                        $isValid = true;
                    } elseif ($target_class_id !== 'graduate') {
                        if (is_string($target_class_id) && stripos($target_class_id, 'Waiting Room') !== false) {
                            $targetClass = DB::table('classes')->where('name', $target_class_id)->first();
                            if ($targetClass) {
                                $target_class_id = $targetClass->id;
                            }
                        } else {
                            $targetClass = DB::table('classes')->where('id', $target_class_id)->first();
                        }
                        if ($targetClass && in_array($targetClass->name, $validTargetsData['names'])) {
                            $isValid = true;
                        }
                    }

                    if (! $isValid) {
                        return response()->json(['error' => 'Backend Validation Error: Invalid target class. Reverse promotions are not allowed.'], 400);
                    }
                }
            }
            if ($target_class_id === 'graduate') {
                DB::table('students')->where('id', $student_id)->update([
                    'status' => 'graduated',
                    'class_id' => null,
                ]);
            } else {
                DB::table('students')->where('id', $student_id)->update([
                    'class_id' => $target_class_id,
                    'status' => $status,
                ]);
            }

            return response()->json(['message' => 'Student promotion/status updated successfully.']);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function promotedClasses(Request $request)
    {
        $this->requireAdmin();

        $session_name = $request->query('session_name');
        try {
            $settings = DB::table('system_settings')->latest('id')->first();
            $targetSession = $session_name ?: ($settings ? $settings->active_session : '');

            $rows = DB::table('promoted_classes')->where('session_name', $targetSession)->pluck('class_id')->toArray();

            return response()->json($rows);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function resetPromotedClasses(Request $request)
    {
        $this->requireAdmin();

        $session_name = $request->input('session_name');
        try {
            $settings = DB::table('system_settings')->latest('id')->first();
            $targetSession = $session_name ?: ($settings ? $settings->active_session : '');

            DB::table('promoted_classes')->where('session_name', $targetSession)->delete();

            return response()->json(['message' => 'Promotion tracking reset for session.']);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function fastTrackGraduate(Request $request)
    {
        $this->requireAdmin();

        $request->validate([
            'student_id' => 'required|integer',
            'class_id' => 'required|integer',
        ]);

        try {
            $updated = DB::table('students')
                ->where('id', $request->input('student_id'))
                ->update([
                    'class_id' => $request->input('class_id'),
                    'updated_at' => now(),
                ]);

            if ($updated) {
                return response()->json(['message' => 'Student successfully moved from graduate list to active class.']);
            }

            return response()->json(['error' => 'Student not found.'], 404);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function bulkStatusUpdate(Request $request)
    {
        $this->requireAdmin();

        $student_ids = $request->input('student_ids');
        $status = $request->input('status'); // 'active', 'inactive', 'graduated'
        if (! $student_ids || ! is_array($student_ids) || ! $status) {
            return response()->json(['error' => 'Invalid data provided.'], 400);
        }

        try {
            DB::beginTransaction();
            DB::table('students')->whereIn('id', $student_ids)->update(['status' => $status]);
            DB::commit();

            return response()->json(['message' => 'Status updated successfully.']);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function bulkClassUpdate(Request $request)
    {
        $this->requireAdmin();

        $student_ids = $request->input('student_ids');
        $class_id = $request->input('class_id');
        if (! $student_ids || ! is_array($student_ids) || ! $class_id) {
            return response()->json(['error' => 'Invalid data provided.'], 400);
        }

        try {
            DB::beginTransaction();
            DB::table('students')->whereIn('id', $student_ids)->update(['class_id' => $class_id]);
            DB::commit();

            return response()->json(['message' => 'Class updated successfully.']);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }

    public function destroy($id)
    {
        $this->requireAdmin();

        try {
            DB::beginTransaction();

            $studentUser = DB::table('users')->where('id', $id)->where('role', 'student')->first();
            if (! $studentUser) {
                DB::rollBack();

                return response()->json(['error' => 'Student not found.'], 404);
            }

            // Deleting the user will cascade to students, grades, fee_invoices, etc.
            DB::table('users')->where('id', $id)->delete();

            DB::commit();

            return response()->json(['message' => 'Student deleted successfully.']);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json(['error' => 'Failed to delete student: '.$e->getMessage()], 500);
        }
    }
}
