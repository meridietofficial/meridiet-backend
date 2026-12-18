import { query, execute, withTransaction } from '../config/database';
import mysql from 'mysql2/promise';

export interface GymOwnerRegistrationPayment {
  id: number;
  gym_owner_id: number;
  email: string;
  amount: number;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  status: 'pending' | 'paid' | 'failed';
  payment_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export const createGymOwnerRegistrationPayment = async (data: {
  gym_owner_id: number;
  email: string;
  amount: number;
  razorpay_order_id: string;
}): Promise<GymOwnerRegistrationPayment> => {
  const result = await execute(
    `INSERT INTO gym_owner_registration_payments
       (gym_owner_id, email, amount, razorpay_order_id, status)
     VALUES (?, ?, ?, ?, 'pending')`,
    [data.gym_owner_id, data.email, data.amount, data.razorpay_order_id],
  );
  const rows = await query<GymOwnerRegistrationPayment>(
    'SELECT * FROM gym_owner_registration_payments WHERE id = ? LIMIT 1',
    [result.insertId],
  );
  return rows[0];
};

export const findGymOwnerRegistrationPaymentByOrderId = async (
  razorpay_order_id: string,
): Promise<GymOwnerRegistrationPayment | null> => {
  const rows = await query<GymOwnerRegistrationPayment>(
    'SELECT * FROM gym_owner_registration_payments WHERE razorpay_order_id = ? LIMIT 1',
    [razorpay_order_id],
  );
  return rows[0] ?? null;
};

export const findPaidGymOwnerRegistrationPayment = async (
  gym_owner_id: number,
): Promise<GymOwnerRegistrationPayment | null> => {
  const rows = await query<GymOwnerRegistrationPayment>(
    `SELECT * FROM gym_owner_registration_payments
     WHERE gym_owner_id = ? AND status = 'paid'
     ORDER BY created_at DESC LIMIT 1`,
    [gym_owner_id],
  );
  return rows[0] ?? null;
};

// Atomic mark-paid: guards against double processing with AND status != 'paid'
export const markGymOwnerRegistrationPaid = async (
  razorpay_order_id: string,
  razorpay_payment_id: string,
  razorpay_signature: string,
): Promise<{ success: boolean; gym_owner_id: number | null }> => {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute<mysql.RowDataPacket[]>(
      `SELECT id, gym_owner_id, status
       FROM gym_owner_registration_payments
       WHERE razorpay_order_id = ? AND status != 'paid'
       FOR UPDATE`,
      [razorpay_order_id],
    );
    if (!rows[0]) return { success: false, gym_owner_id: null };

    await conn.execute(
      `UPDATE gym_owner_registration_payments
       SET status = 'paid',
           razorpay_payment_id = ?,
           razorpay_signature = ?,
           payment_verified_at = NOW()
       WHERE id = ?`,
      [razorpay_payment_id, razorpay_signature, rows[0].id],
    );

    return { success: true, gym_owner_id: rows[0].gym_owner_id as number };
  });
};

export const markGymOwnerRegistrationFailed = async (
  razorpay_order_id: string,
): Promise<void> => {
  await execute(
    `UPDATE gym_owner_registration_payments
     SET status = 'failed'
     WHERE razorpay_order_id = ? AND status = 'pending'`,
    [razorpay_order_id],
  );
};
