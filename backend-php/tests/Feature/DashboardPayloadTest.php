<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DashboardPayloadTest extends TestCase
{
    use RefreshDatabase;

    public function test_summary_lists_omit_images_but_profiles_and_legacy_lists_retain_them(): void
    {
        $photo = 'data:image/png;base64,'.str_repeat('A', 150000);
        $admin = User::create(['username' => 'payload-admin', 'full_name' => 'Admin', 'password_hash' => bcrypt('password'), 'role' => 'admin']);
        $student = User::create(['username' => 'payload-student', 'full_name' => 'Alumni Student', 'password_hash' => bcrypt('password'), 'role' => 'student', 'passport_photo' => $photo]);
        $teacher = User::create(['username' => 'payload-teacher', 'full_name' => 'Teacher', 'password_hash' => bcrypt('password'), 'role' => 'teacher', 'passport_photo' => $photo]);
        DB::table('students')->insert(['id' => $student->id, 'admission_number' => 'PAYLOAD-1', 'status' => 'graduated']);
        DB::table('teachers')->insert(['id' => $teacher->id, 'signature' => $photo]);
        $this->actingAs($admin, 'api');
        $students = $this->getJson('/api/students?summary=1')->assertOk()->assertJsonPath('0.status', 'graduated');
        $this->assertArrayNotHasKey('passport_photo', $students->json('0'));
        $this->assertLessThan(3000, strlen($students->getContent()));
        $teachers = $this->getJson('/api/teachers?summary=1')->assertOk();
        foreach (['passport_photo', 'signature', 'digital_signature'] as $field) {
            $this->assertArrayNotHasKey($field, $teachers->json('0'));
        }
        $this->assertLessThan(3000, strlen($teachers->getContent()));
        $this->getJson('/api/students')->assertJsonPath('0.passport_photo', $photo);
        $this->getJson('/api/teachers')->assertJsonPath('0.passport_photo', $photo)->assertJsonPath('0.signature', $photo);
        $this->getJson('/api/students/'.$student->id)->assertOk()->assertJsonPath('passport_photo', $photo);
        $this->getJson('/api/teachers/'.$teacher->id)->assertOk()->assertJsonPath('passport_photo', $photo)->assertJsonPath('digital_signature', $photo)->assertJsonPath('full_name', 'Teacher');
        $this->assertDatabaseHas('users', ['id' => $student->id, 'passport_photo' => $photo]);
        $this->actingAs($student, 'api')->getJson('/api/teachers?summary=1')->assertForbidden();
        $this->getJson('/api/students?summary=1')->assertForbidden();
        $this->getJson('/api/teachers/'.$teacher->id)->assertForbidden();
    }

    public function test_indexes_skip_equivalents_and_rollback_preserves_preexisting_indexes(): void
    {
        $migration = require database_path('migrations/2026_10_20_132910_add_dashboard_query_indexes.php');
        $this->assertTrue(Schema::hasIndex('users', 'dashboard_users_role_name_idx'));
        $this->assertTrue(Schema::hasIndex('grades', 'dashboard_grades_subject_period_student_idx'));
        $userPlan = DB::select('EXPLAIN QUERY PLAN SELECT id FROM users WHERE role = ? ORDER BY full_name', ['teacher']);
        $gradePlan = DB::select('EXPLAIN QUERY PLAN SELECT DISTINCT student_id FROM grades WHERE subject_id = ? AND term = ? AND academic_year = ?', [1, '1st Term', '2026/2027']);
        $this->assertStringContainsString('dashboard_users_role_name_idx', json_encode($userPlan));
        $this->assertStringContainsString('dashboard_grades_subject_period_student_idx', json_encode($gradePlan));
        $migration->down();
        Schema::table('users', fn ($table) => $table->index(['role', 'full_name'], 'existing_role_name'));
        $migration->up();
        $this->assertFalse(Schema::hasIndex('users', 'dashboard_users_role_name_idx'));
        $this->assertTrue(Schema::hasIndex('grades', 'dashboard_grades_subject_period_student_idx'));
        $migration->down();
        $this->assertTrue(Schema::hasIndex('users', 'existing_role_name'));
        Schema::table('users', fn ($table) => $table->dropIndex('existing_role_name'));
        $migration->up();
    }
}
