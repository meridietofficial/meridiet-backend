import { query, execute } from '../config/database';

export interface GymOwnerCreditsPurchase {
  id: number;
  gym_owner_id: number;
  amount: number;
  credits_added: number;
  status: 'pending' | 'paid' | 'failed';
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  created_at: Date;
  updated_at: Date;
}

export const createCreditsPurchaseOrder = async (
  gymOwnerId: number,
  amount: number,
  orderId: string,
): Promise<void> => {
  await execute(
    `INSERT INTO gym_owner_credits_purchases (gym_owner_id, amount, credits_added, razorpay_order_id)
     VALUES (?, ?, ?, ?)`,
    [gymOwnerId, amount, amount, orderId],
  );
};

export const findCreditsPurchaseByOrderId = async (
  orderId: string,
): Promise<GymOwnerCreditsPurchase | null> => {
  const rows = await query<GymOwnerCreditsPurchase>(
    'SELECT * FROM gym_owner_credits_purchases WHERE razorpay_order_id = ? LIMIT 1',
    [orderId],
  );
  return rows[0] ?? null;
};

export const markCreditsPurchasePaid = async (
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<boolean> => {
  const result = await execute(
    `UPDATE gym_owner_credits_purchases
     SET status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?
     WHERE razorpay_order_id = ? AND status = 'pending'`,
    [paymentId, signature, orderId],
  );
  return result.affectedRows > 0;
};

export const markCreditsPurchaseFailed = async (orderId: string): Promise<void> => {
  await execute(
    `UPDATE gym_owner_credits_purchases SET status = 'failed'
     WHERE razorpay_order_id = ? AND status = 'pending'`,
    [orderId],
  );
};

export const listCreditsPurchasesByGymOwner = async (
  gymOwnerId: number,
  page: number,
  limit: number,
): Promise<{ rows: GymOwnerCreditsPurchase[]; total: number }> => {
  const offset = (page - 1) * limit;
  const [rows, countRows] = await Promise.all([
    query<GymOwnerCreditsPurchase>(
      `SELECT * FROM gym_owner_credits_purchases
       WHERE gym_owner_id = ?
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [gymOwnerId],
    ),
    query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM gym_owner_credits_purchases WHERE gym_owner_id = ?',
      [gymOwnerId],
    ),
  ]);
  return { rows, total: Number(countRows[0]?.total ?? 0) };
};
