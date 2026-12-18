import mysql from 'mysql2/promise';
import { query, execute, withTransaction } from '../config/database';
import type { CreditsTransactionSource } from './GymOwnerCreditsTransaction';

export interface GymOwner {
  id: number;
  user_id: number;
  gym_name: string;
  city: string | null;
  state: string | null;
  address: string | null;
  pincode: string | null;
  is_verified: boolean;
  subscription_status: 'unpaid' | 'active' | 'expired';
  subscription_starts_at: Date | null;
  subscription_ends_at: Date | null;
  plan_credits: number;
  logo_url: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface GymOwnerWithUser extends GymOwner {
  full_name: string;
  email: string | null;
  phone_code: string | null;
  phone_number: string | null;
  is_active: boolean;
  avatar_url: string | null;
}

export interface CreateGymOwnerData {
  user_id: number;
  gym_name: string;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  pincode?: string | null;
}

export interface UpdateGymOwnerData {
  gym_name?: string;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  pincode?: string | null;
  logo_url?: string | null;
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

export const createGymOwner = async (data: CreateGymOwnerData) => {
  const result = await execute(
    `INSERT INTO gym_owners (user_id, gym_name, city, state, address, pincode, plan_credits)
     VALUES (?, ?, ?, ?, ?, ?, 500)`,
    [
      data.user_id,
      data.gym_name,
      data.city ?? null,
      data.state ?? null,
      data.address ?? null,
      data.pincode ?? null,
    ],
  );
  return findGymOwnerById(result.insertId);
};

export const findGymOwnerByUserId = async (user_id: number) => {
  // Lazy expiry: mark active subscriptions as expired if past end date
  await execute(
    `UPDATE gym_owners SET subscription_status = 'expired'
     WHERE user_id = ? AND subscription_status = 'active' AND subscription_ends_at < NOW()`,
    [user_id],
  );
  const rows = await query<GymOwner>(
    'SELECT * FROM gym_owners WHERE user_id = ? LIMIT 1',
    [user_id],
  );
  return rows[0] ?? null;
};

export const findGymOwnerById = async (id: number) => {
  // Lazy expiry: mark active subscriptions as expired if past end date
  await execute(
    `UPDATE gym_owners SET subscription_status = 'expired'
     WHERE id = ? AND subscription_status = 'active' AND subscription_ends_at < NOW()`,
    [id],
  );
  const rows = await query<GymOwnerWithUser>(
    `SELECT g.*, u.full_name, u.email, u.phone_code, u.phone_number, u.is_active, u.avatar_url
     FROM gym_owners g
     JOIN users u ON g.user_id = u.id
     WHERE g.id = ? AND u.is_delete = 0
     LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
};

export const updateGymOwner = async (id: number, data: UpdateGymOwnerData) => {
  const fields = Object.keys(data).map((k) => `${k} = ?`).join(', ');
  const values = [...Object.values(data), id];
  await execute(`UPDATE gym_owners SET ${fields} WHERE id = ?`, values);
  return findGymOwnerById(id);
};

export const verifyGymOwner = async (id: number) => {
  await execute('UPDATE gym_owners SET is_verified = 1 WHERE id = ?', [id]);
};

// Activate subscription after first payment (also sets is_verified = 1)
export const activateGymOwnerSubscription = async (id: number): Promise<void> => {
  await execute(
    `UPDATE gym_owners
     SET is_verified = 1,
         subscription_status = 'active',
         subscription_starts_at = NOW(),
         subscription_ends_at = DATE_ADD(NOW(), INTERVAL 1 YEAR)
     WHERE id = ?`,
    [id],
  );
};

// Renew subscription (1 year from today; resets start date)
export const renewGymOwnerSubscription = async (id: number): Promise<void> => {
  await execute(
    `UPDATE gym_owners
     SET subscription_status = 'active',
         subscription_starts_at = NOW(),
         subscription_ends_at = DATE_ADD(NOW(), INTERVAL 1 YEAR)
     WHERE id = ?`,
    [id],
  );
};

// ── Admin paginated list ───────────────────────────────────────────────────────

export interface GymOwnerListFilters {
  page: number;
  limit: number;
  search?: string;
  is_verified?: 0 | 1;
  status?: string;
  subscriptionStatus?: string;
  sortBy?: string;
  sortOrder?: string;
  startDate?: string;
  endDate?: string;
}

const ALLOWED_SORT_COLS: Record<string, string> = {
  full_name:  'u.full_name',
  created_at: 'g.created_at',
};

export const getGymOwnersPaginated = async (filters: GymOwnerListFilters) => {
  const { page, limit, search, is_verified, status, subscriptionStatus, sortBy, sortOrder, startDate, endDate } = filters;
  const offset = (page - 1) * limit;

  const conditions: string[] = ['u.is_delete = 0'];
  const params: unknown[] = [];

  if (is_verified !== undefined) {
    conditions.push(`g.is_verified = ${is_verified}`);
  }

  if (search) {
    const like = `%${search}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone_number LIKE ? OR g.gym_name LIKE ?)');
    params.push(like, like, like, like);
  }

  if (status === 'active')  conditions.push('u.is_active = 1');
  if (status === 'blocked') conditions.push('u.is_active = 0');

  if (subscriptionStatus && ['active', 'expired', 'unpaid'].includes(subscriptionStatus)) {
    conditions.push('g.subscription_status = ?');
    params.push(subscriptionStatus);
  }

  if (startDate) { conditions.push('DATE(g.created_at) >= ?'); params.push(startDate); }
  if (endDate)   { conditions.push('DATE(g.created_at) <= ?'); params.push(endDate); }

  const where   = conditions.join(' AND ');
  const sortCol = (sortBy && ALLOWED_SORT_COLS[sortBy]) || 'g.created_at';
  const sortDir = sortOrder === 'ASC' ? 'ASC' : 'DESC';

  const [rows, countRows] = await Promise.all([
    query<GymOwnerWithUser>(
      `SELECT g.*, u.full_name, u.email, u.phone_code, u.phone_number, u.is_active, u.avatar_url
       FROM gym_owners g
       JOIN users u ON g.user_id = u.id
       WHERE ${where}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM gym_owners g JOIN users u ON g.user_id = u.id WHERE ${where}`,
      params,
    ),
  ]);

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

// ── Wallet ─────────────────────────────────────────────────────────────────────

export const PLAN_COST_1_WEEK  = 50;
export const PLAN_COST_1_MONTH = 100;

export type GymOwnerDebitResult =
  | { debited: true; new_balance: number }
  | { debited: false; reason: 'insufficient_balance' | 'already_charged' | 'gym_owner_not_found' };

export const debitGymOwnerForDietPlan = async (
  gymOwnerId: number,
  cost: number,
  planId?: number,
): Promise<GymOwnerDebitResult> => {
  try {
    const newBalance = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<mysql.RowDataPacket[]>(
        'SELECT id, plan_credits FROM gym_owners WHERE id = ? FOR UPDATE',
        [gymOwnerId],
      );
      if (!rows[0]) throw new Error('GYM_OWNER_NOT_FOUND');

      const credits = Number(rows[0].plan_credits);
      if (credits < cost) throw new Error('INSUFFICIENT_BALANCE');

      const newBal = credits - cost;

      await conn.execute(
        'UPDATE gym_owners SET plan_credits = plan_credits - ? WHERE id = ?',
        [cost, gymOwnerId],
      );

      await conn.execute(
        `INSERT INTO gym_owner_credits_transactions
           (gym_owner_id, type, amount, balance_after, source, description, reference_id)
         VALUES (?, 'debit', ?, ?, 'plan_generation', ?, ?)`,
        [gymOwnerId, cost, newBal, `Diet plan generated — ₹${cost} deducted`, planId ? `plan_${planId}` : null],
      );

      return newBal;
    });

    return { debited: true, new_balance: newBalance };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
      return { debited: false, reason: 'insufficient_balance' };
    }
    if (err instanceof Error && err.message === 'GYM_OWNER_NOT_FOUND') {
      return { debited: false, reason: 'gym_owner_not_found' };
    }
    throw err;
  }
};

export type GymOwnerCreditResult =
  | { credited: true; new_balance: number }
  | { credited: false; reason: 'gym_owner_not_found' | 'already_credited' };

export const creditGymOwnerPlanCredits = async (
  gymOwnerId: number,
  amount: number,
  source: CreditsTransactionSource = 'recharge',
  description?: string,
  referenceId?: string | null,
): Promise<GymOwnerCreditResult> => {
  // Idempotency guard: if a reference_id is provided, skip if already processed
  if (referenceId) {
    const existing = await query<{ id: number }>(
      'SELECT id FROM gym_owner_credits_transactions WHERE reference_id = ? LIMIT 1',
      [referenceId],
    );
    if (existing.length > 0) return { credited: false, reason: 'already_credited' };
  }

  try {
    const newBalance = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<mysql.RowDataPacket[]>(
        'SELECT id, plan_credits FROM gym_owners WHERE id = ? FOR UPDATE',
        [gymOwnerId],
      );
      if (!rows[0]) throw new Error('GYM_OWNER_NOT_FOUND');

      const newBal = Number(rows[0].plan_credits) + amount;

      await conn.execute(
        'UPDATE gym_owners SET plan_credits = plan_credits + ? WHERE id = ?',
        [amount, gymOwnerId],
      );

      await conn.execute(
        `INSERT INTO gym_owner_credits_transactions
           (gym_owner_id, type, amount, balance_after, source, description, reference_id)
         VALUES (?, 'credit', ?, ?, ?, ?, ?)`,
        [gymOwnerId, amount, newBal, source, description ?? `₹${amount} credits added`, referenceId ?? null],
      );

      return newBal;
    });

    return { credited: true, new_balance: newBalance };
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'GYM_OWNER_NOT_FOUND') {
      return { credited: false, reason: 'gym_owner_not_found' };
    }
    throw err;
  }
};

export const adminCreditGymOwnerPlanCredits = async (
  gymOwnerId: number,
  amount: number,
): Promise<GymOwnerCreditResult> => {
  return creditGymOwnerPlanCredits(gymOwnerId, amount, 'admin_credit', `Admin credited ₹${amount} plan credits`);
};
