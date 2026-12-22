<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TeacherController extends Controller
{
    public function index(Request $request)
    {
        $this->requireAdmin();

        $query = DB::table('users')
            ->leftJoin('teachers', 'users.id', '=', 'teachers.id')
            ->where('users.role', 'teacher')
            ->select(
                'users.id', 'users.username', 'users.full_name', 'users.email', 'users.passport_photo', 'users.created_at', 'teachers.status',
                'teachers.surname', 'teachers.first_name', 'teachers.other_names', 'teachers.address', 'teachers.state_of_residence', 'teachers.lga_of_residence',
                'teachers.signature as digital_signature', 'teachers.signature',
                'teachers.phone_number', 'teachers.date_of_birth', 'teachers.qualification', 'teachers.discipline', 'teachers.employment_category'
            )
            ->orderBy('users.full_name');

        if ($request->boolean('summary')) {
            $query->select(array_values(array_filter($query->columns, fn ($column) => ! in_array($column, ['users.passport_photo', 'teachers.signature as digital_signature', 'teachers.signature'], true))));
        }
        $teachers = $query->get();

        return response()->json($teachers);
    }

    public function show($id)
    {
        $user = $this->authenticatedUser();
        abort_unless(
            $user && ($user->role === 'admin' || ($user->role === 'teacher' && (string) $user->id === (string) $id)),
            403
        );

        $teacher = DB::table('teachers')->where('id', $id)->first();
        if (! $teacher) {
            return response()->json(['error' => 'Teacher not found'], 404);
        }

        $profile = DB::table('users')->where('id', $id)->first(['full_name', 'username', 'email', 'passport_photo']);
        if ($profile) {
            foreach ((array) $profile as $key => $value) {
                $teacher->{$key} = $value;
            }
        }
        $teacher->digital_signature = $teacher->signature;

        return response()->json($teacher);
    }

    public function store(Request $request)
    {
        $this->requireAdmin();

        $request->validate([
            'surname' => 'required|string',
            'first_name' => 'required|string',
            'address' => 'required|string',
            'signature' => 'required|string',
        ]);

        $id = DB::table('teachers')->insertGetId([
            'surname' => $request->surname,
            'first_name' => $request->first_name,
            'other_names' => $request->other_names,
            'address' => $request->address,
            'state_of_residence' => $request->state_of_residence,
            'lga_of_residence' => $request->lga_of_residence,
            'signature' => $request->signature,
            'status' => $request->status ?? 'active',
        ]);

        return response()->json(['message' => 'Teacher created successfully', 'id' => $id], 201);
    }

    public function update(Request $request, $id)
    {
        $this->requireAdmin();

        $validated = $request->validate([
            'surname' => 'sometimes|required|string',
            'first_name' => 'sometimes|required|string',
            'other_names' => 'sometimes|nullable|string',
            'address' => 'sometimes|required|string',
            'state_of_residence' => 'sometimes|nullable|string',
            'lga_of_residence' => 'sometimes|nullable|string',
            'signature' => 'sometimes|required|string',
            'status' => 'sometimes|required|in:active,inactive,suspended,archived',
        ]);

        if (! DB::table('teachers')->where('id', $id)->exists()) {
            return response()->json(['error' => 'Teacher not found'], 404);
        }

        DB::table('teachers')->where('id', $id)->update([
            ...$validated,
            'updated_at' => now(),
        ]);

        return response()->json(['message' => 'Teacher updated successfully']);
    }

    public function destroy($id)
    {
        $user = auth('api')->user();
        if ($user->role !== 'admin') {
            return response()->json(['error' => 'Permission denied: Only Admins can delete teachers.'], 403);
        }

        try {
            DB::beginTransaction();

            $teacherUser = DB::table('users')->where('id', $id)->where('role', 'teacher')->first();
            if (! $teacherUser) {
                return response()->json(['error' => 'Teacher not found.'], 404);
            }

            // Deleting the user will cascade to teachers table
            DB::table('users')->where('id', $id)->delete();

            DB::commit();

            return response()->json(['message' => 'Teacher deleted successfully.']);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json(['error' => 'Failed to delete teacher: '.$e->getMessage()], 500);
        }
    }

    public function assignments(Request $request)
    {
        $userId = auth('api')->user()->id;

        try {
            $classes = DB::table('class_subjects')
                ->join('classes', 'class_subjects.class_id', '=', 'classes.id')
                ->join('subjects', 'class_subjects.subject_id', '=', 'subjects.id')
                ->where('class_subjects.teacher_id', $userId)
                ->select(
                    'class_subjects.class_id',
                    'class_subjects.subject_id',
                    'classes.name as class_name',
                    'subjects.name as subject_name'
                )
                ->get();

            $formClass = DB::table('classes')->where('form_master_id', $userId)->select('id', 'name', 'tier')->first();

            return response()->json([
                'subjects' => $classes,
                'formClass' => $formClass ?: null,
            ]);
        } catch (\Exception $e) {
            Log::error($e->getMessage());

            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }
}
