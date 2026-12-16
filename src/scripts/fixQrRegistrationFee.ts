import 'dotenv/config';
import { query, execute, disconnectDatabase } from '../config/database';

// Marks a dietitian registration-fee payment as paid for a dietitian who paid
// via QR (offline/UPI) rather than through the Razorpay website flow.
//
// Updates all three tables that the normal verify-payment flow touches:
//   1. dietitian_registration_payments → status = 'paid'
//   2. dietitians                      → subscription_status = 'active', activated_at = NOW()
//   3. dietitian_wallet_transactions   → +500 plan_credits registration bonus (idempotent)
//
// Usage:
//   ORDER_ID=order_UB07bKlcLYbM3r npx ts-node src/scripts/fixQrRegistrationFee.ts

const ORDER_ID   = process.env.ORDER_ID ?? '';
const PAYMENT_ID = 'manual_admin_completion';

const run = async () => {
  if (!ORDER_ID) {
    console.error('Set ORDER_ID before running. Example:');
    console.error('  ORDER_ID=order_UB07bKlcLYbM3r npx ts-node src/scripts/fixQrRegistrationFee.ts');
    process.exit(1);
  }

  console.log(`\nLooking up registration payment for order_id: ${ORDER_ID}\n`);

  const rows = await query<{
    id: number;
    email: string;
    dietitian_id: number | null;
    amount: number;
    status: string;
    razorpay_payment_id: string | null;
  }>(
    `SELECT id, email, dietitian_id, amount, status, razorpay_payment_id
     FROM dietitian_registration_payments
     WHERE razorpay_order_id = ?
     LIMIT 1`,
    [ORDER_ID],
  );

  if (rows.length === 0) {
    console.error(`No record found for razorpay_order_id = ${ORDER_ID}. Exiting.`);
    process.exit(1);
  }

  const rec = rows[0];
  console.log('Found registration payment:');
  console.log(rec);

  if (rec.status === 'paid') {
    console.log('\nAlready marked as paid. Nothing to do.');
    await disconnectDatabase();
    return;
  }

  if (!rec.dietitian_id) {
    console.error('dietitian_id is NULL — cannot activate subscription. Exiting.');
    process.exit(1);
  }

  // ── 1. Mark registration payment as paid ─────────────────────────────────
  console.log(`\n[1/3] Marking dietitian_registration_payments ID=${rec.id} as paid...`);
  await execute(
    `UPDATE dietitian_registration_payments
        SET status              = 'paid',
            razorpay_payment_id = ?,
            razorpay_signature  = ?,
            payment_verified_at = NOW()
      WHERE id = ? AND status != 'paid'`,
    [PAYMENT_ID, PAYMENT_ID, rec.id],
  );
  console.log('    ✓ status → paid');

  // ── 2. Activate dietitian subscription ───────────────────────────────────
  console.log(`[2/3] Activating dietitian ID=${rec.dietitian_id}...`);
  await execute(
    `UPDATE dietitians
        SET subscription_status = 'active',
            activated_at        = NOW()
      WHERE id = ?`,
    [rec.dietitian_id],
  );
  console.log('    ✓ subscription_status → active');

  // ── 3. Credit 500 plan_credits registration bonus (idempotent) ───────────
  const refId = `reg_bonus_${rec.dietitian_id}`;
  const existing = await query<{ id: number }>(
    `SELECT id FROM dietitian_wallet_transactions WHERE dietitian_id = ? AND reference_id = ? LIMIT 1`,
    [rec.dietitian_id, refId],
  );

  if (existing.length > 0) {
    console.log(`[3/3] Registration bonus already credited (transaction exists). Skipping.`);
  } else {
    console.log(`[3/3] Crediting 500 plan_credits bonus to dietitian ID=${rec.dietitian_id}...`);

    const balRows = await query<{ plan_credits: number }>(
      'SELECT plan_credits FROM dietitians WHERE id = ? LIMIT 1',
      [rec.dietitian_id],
    );
    const currentBal = Number(balRows[0]?.plan_credits ?? 0);
    const newBal     = currentBal + 500;

    await execute('UPDATE dietitians SET plan_credits = plan_credits + 500 WHERE id = ?', [rec.dietitian_id]);
    await execute(
      `INSERT INTO dietitian_wallet_transactions
         (dietitian_id, type, wallet, source, gross_amount, commission, net_amount,
          balance_after, description, reference_id, appointment_id, approved_by)
       VALUES (?, 'credit', 'plan', 'admin_plan_credit', 500, 0, 500, ?, ?, ?, NULL, NULL)`,
      [rec.dietitian_id, newBal, '500 AI diet plan credits — registration fee payment bonus', refId],
    );
    console.log(`    ✓ plan_credits +500 → ${newBal}`);
  }

  console.log(`\n✅ Done!`);
  console.log(`   dietitian_registration_payments.status → paid`);
  console.log(`   dietitians.subscription_status         → active`);
  console.log(`   registration bonus (500 credits)       → credited`);
  console.log(`   email: ${rec.email}, amount: ₹${rec.amount}\n`);

  await disconnectDatabase();
};

run().catch((err) => {
  console.error('Script error:', err);
  process.exit(1);
});
