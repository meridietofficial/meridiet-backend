import { query, execute } from '../config/database';

export type CreditsTransactionSource = 'recharge' | 'admin_credit' | 'plan_generation' | 'signup_bonus';

export interface GymOwnerCreditsTransaction {
  id: number;
  gym_owner_id: number;
  type: 'credit' | 'debit';
  amount: number;
  balance_after: number;
  source: CreditsTransactionSource;
  description: string;
  reference_id: string | null;
  created_at: Date;
}

export const insertCreditsTransaction = async (data: {
  gym_owner_id: number;
  type: 'credit' | 'debit';
  amount: number;
  balance_after: number;
  source: CreditsTransactionSource;
  description: string;
  reference_id?: string | null;
}): Promise<void> => {
  await execute(
    `INSERT INTO gym_owner_credits_transactions
       (gym_owner_id, type, amount, balance_after, source, description, reference_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      data.gym_owner_id,
      data.type,
      data.amount,
      data.balance_after,
      data.source,
      data.description,
      data.reference_id ?? null,
    ],
  );
};

export const listCreditsTransactions = async (
  gymOwnerId: number,
  page: number,
  limit: number,
): Promise<{ rows: GymOwnerCreditsTransaction[]; total: number }> => {
  const offset = (page - 1) * limit;
  const [rows, countRows] = await Promise.all([
    query<GymOwnerCreditsTransaction>(
      `SELECT * FROM gym_owner_credits_transactions
       WHERE gym_owner_id = ?
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [gymOwnerId],
    ),
    query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM gym_owner_credits_transactions WHERE gym_owner_id = ?',
      [gymOwnerId],
    ),
  ]);
  return { rows, total: Number(countRows[0]?.total ?? 0) };
};
