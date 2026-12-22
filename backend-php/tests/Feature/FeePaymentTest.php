<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

class FeePaymentTest extends TestCase
{
    use RefreshDatabase;

    private int $studentId;

    private int $invoiceId;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        $admin = User::create(['username' => 'payments-admin', 'full_name' => 'Accounts Admin', 'password_hash' => bcrypt('password'), 'role' => 'admin', 'permissions' => []]);
        $student = User::create(['username' => 'payments-student', 'full_name' => 'Payment Student', 'password_hash' => bcrypt('password'), 'role' => 'student']);
        $this->studentId = $student->id;
        DB::table('students')->insert(['id' => $student->id, 'admission_number' => 'PAY-001']);
        $this->invoiceId = DB::table('fee_invoices')->insertGetId(['student_id' => $student->id, 'title' => 'School fees', 'amount_due' => 50000, 'amount_paid' => 0, 'status' => 'unpaid']);
        $this->actingAs($admin, 'api');
    }

    private function payment(float $amount, ?string $reference = null): array
    {
        return ['invoice_id' => $this->invoiceId, 'amount_paid' => $amount, 'payment_method' => 'Cash', 'payment_reference' => $reference ?? (string) Str::uuid()];
    }

    public function test_history_loads_existing_invoices_without_any_receipts(): void
    {
        $this->getJson('/api/fees/student/'.$this->studentId)->assertOk()->assertJsonCount(1, 'invoices')->assertJsonCount(0, 'receipts');
    }

    public function test_partial_and_full_payments_create_receipts_and_update_balances(): void
    {
        $first = $this->postJson('/api/fees/pay', $this->payment(20000))->assertOk()->assertJsonPath('receipt.full_name', 'Payment Student')->assertJsonPath('receipt.status', 'partial');
        $this->assertEquals(20000, $first->json('receipt.amount_paid'));
        $this->assertEquals(20000, $first->json('receipt.true_amount_paid'));
        $this->postJson('/api/fees/pay', $this->payment(30000))->assertOk()->assertJsonPath('receipt.status', 'paid');
        $this->assertDatabaseHas('fee_invoices', ['id' => $this->invoiceId, 'amount_paid' => 50000, 'status' => 'paid']);
        $this->getJson('/api/fees/student/'.$this->studentId)->assertOk()->assertJsonCount(2, 'receipts');
    }

    public function test_retrying_the_same_payment_returns_the_same_receipt_without_charging_again(): void
    {
        $payload = $this->payment(50000);
        $first = $this->postJson('/api/fees/pay', $payload)->assertOk();
        $this->postJson('/api/fees/pay', $payload)->assertOk()->assertJsonPath('receipt_number', $first->json('receipt_number'));
        $this->assertDatabaseCount('fee_receipts', 1);
        $this->assertDatabaseHas('fee_invoices', ['id' => $this->invoiceId, 'amount_paid' => 50000]);
        $payload['amount_paid'] = 10000;
        $this->postJson('/api/fees/pay', $payload)->assertStatus(409);
    }

    public function test_invalid_and_excess_payments_leave_the_balance_unchanged(): void
    {
        foreach ([0, -1, 50001, 0.001] as $amount) {
            $this->postJson('/api/fees/pay', $this->payment($amount))->assertUnprocessable();
        }
        $this->assertDatabaseCount('fee_receipts', 0);
        $this->assertDatabaseHas('fee_invoices', ['id' => $this->invoiceId, 'amount_paid' => 0]);
    }

    public function test_migration_preserves_existing_receipts_and_invoice_totals(): void
    {
        $this->postJson('/api/fees/pay', $this->payment(10000))->assertOk();
        $migration = require database_path('migrations/2026_10_18_182345_create_fee_receipts_table.php');
        $migration->up();
        $migration->down();
        $this->assertDatabaseCount('fee_receipts', 1);
        $this->assertDatabaseHas('fee_invoices', ['id' => $this->invoiceId, 'amount_paid' => 10000]);
    }

    public function test_student_cannot_record_payments_or_view_another_students_history(): void
    {
        $this->actingAs(User::findOrFail($this->studentId), 'api');
        $this->getJson('/api/fees/student/'.$this->studentId)->assertOk();
        $this->getJson('/api/fees/student/999999')->assertForbidden();
        $this->postJson('/api/fees/pay', $this->payment(10000))->assertForbidden();
    }

    public function test_failed_receipt_creation_rolls_back_the_invoice_payment(): void
    {
        Schema::drop('fee_receipts');
        $this->postJson('/api/fees/pay', $this->payment(10000))->assertStatus(500);
        $this->assertDatabaseHas('fee_invoices', ['id' => $this->invoiceId, 'amount_paid' => 0, 'status' => 'unpaid']);
    }
}
