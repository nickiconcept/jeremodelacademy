<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $indexes = [
        'users' => ['dashboard_users_role_name_idx', ['role', 'full_name']],
        'grades' => ['dashboard_grades_subject_period_student_idx', ['subject_id', 'term', 'academic_year', 'student_id']],
    ];

    public function up(): void
    {
        foreach ($this->indexes as $table => [$name, $columns]) {
            foreach (Schema::getIndexes($table) as $existing) {
                if (array_slice($existing['columns'], 0, count($columns)) === $columns) {
                    continue 2;
                }
            }
            Schema::table($table, function (Blueprint $blueprint) use ($name, $columns): void {
                $blueprint->index($columns, $name);
            });
        }
    }

    public function down(): void
    {
        foreach ($this->indexes as $table => [$name]) {
            if (Schema::hasIndex($table, $name)) {
                Schema::table($table, function (Blueprint $blueprint) use ($name): void {
                    $blueprint->dropIndex($name);
                });
            }
        }
    }
};
