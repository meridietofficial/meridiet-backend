import 'dotenv/config';
import { execute, query, disconnectDatabase } from '../config/database';

const run = async () => {
  await execute(
    `UPDATE dietitian_registration_payments
     SET status = 'pending', razorpay_payment_id = NULL, razorpay_signature = NULL, payment_verified_at = NULL
     WHERE id = 103`
  );
  await execute(
    `UPDATE dietitians
     SET subscription_status = 'pending_approval', activated_at = NULL, is_verified = 0, plan_credits = plan_credits - 500
     WHERE id = 222`
  );
  await execute(`DELETE FROM dietitian_wallet_transactions WHERE dietitian_id = 222 AND reference_id = 'reg_bonus_222'`);

  const [reg, diet] = await Promise.all([
    query<any>(`SELECT id, status, razorpay_payment_id, payment_verified_at FROM dietitian_registration_payments WHERE id = 103`),
    query<any>(`SELECT id, subscription_status, activated_at, is_verified, plan_credits FROM dietitians WHERE id = 222`),
  ]);
  console.log('reg payment:', JSON.stringify(reg[0], null, 2));
  console.log('dietitian:', JSON.stringify(diet[0], null, 2));
  await disconnectDatabase();
};
run().catch(console.error);
