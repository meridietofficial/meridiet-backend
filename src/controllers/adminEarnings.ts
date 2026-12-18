import type { Request, Response } from 'express';
import { query, execute } from '../config/database';
import { getSetting } from '../models/Setting';
import { adminCreditEarningsWallet, adminCreditPlanCredits, creditRegistrationBonus } from '../models/DietitianWallet';
import { activateDietitianSubscription, verifyDietitian, findDietitianById } from '../models/Dietitian';
import { activateGymOwnerSubscription } from '../models/GymOwner';
import { sendEmail } from '../services/email';
import { dietitianApprovedEmail } from '../services/emails/dietitianApproved';
import { successResponse, errorResponse } from '../utils/response';

type EarningMode = 'diet_plans' | 'appointments' | 'dietitian_registration' | 'gym_registration' | 'courses' | 'dietitian_recharge' | 'gym_recharge';

const VALID_MODES: EarningMode[] = ['diet_plans', 'appointments', 'dietitian_registration', 'gym_registration', 'courses', 'dietitian_recharge', 'gym_recharge'];

async function fetchCommissionPct(): Promise<number> {
  const raw = await getSetting('platform_commission_pct');
  const pct = raw !== null ? Number(raw) : 25;
  return isNaN(pct) ? 25 : pct;
}

// ── Diet Plan Payments ────────────────────────────────────────────────────────

async function getDietPlanEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'   ? `AND p.status = 'paid'` :
    status === 'pending' ? `AND p.status = 'pending'` :
    status === 'failed'  ? `AND p.status = 'failed'` : '';

  const searchCond = search
    ? `AND (u.full_name LIKE ? OR u.email LIKE ? OR p.razorpay_order_id LIKE ? OR p.razorpay_payment_id LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number;
      user_name: string;
      user_email: string;
      user_avatar: string | null;
      plan: string;
      amount: number;
      final_amount: number | null;
      discount_applied: number | null;
      months_total: number;
      per_month_amount: number;
      currency: string;
      status: string;
      razorpay_order_id: string;
      razorpay_payment_id: string | null;
      created_at: string;
    }>(
      `SELECT p.id, COALESCE(u.full_name, 'Guest') AS user_name, COALESCE(u.email, '') AS user_email,
              u.avatar_url AS user_avatar,
              p.plan, p.amount, p.final_amount, p.discount_applied,
              p.months_total, p.per_month_amount, p.currency, p.status,
              p.razorpay_order_id, p.razorpay_payment_id,
              DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM payments p
       LEFT JOIN users u ON u.id = p.user_id AND u.is_delete = 0
       ${baseWhere}
       ORDER BY p.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM payments p LEFT JOIN users u ON u.id = p.user_id AND u.is_delete = 0 ${baseWhere}`,
      searchParams,
    ),
    query<{ total_revenue: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN p.status = 'paid' THEN COALESCE(p.final_amount, p.amount) ELSE 0 END), 0) AS total_revenue,
         SUM(p.status = 'paid')    AS paid_count,
         SUM(p.status = 'pending') AS pending_count,
         SUM(p.status = 'failed')  AS failed_count
       FROM payments p
       LEFT JOIN users u ON u.id = p.user_id AND u.is_delete = 0
       ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: {
      total_revenue: Number(s?.total_revenue ?? 0),
      paid_count:    Number(s?.paid_count    ?? 0),
      pending_count: Number(s?.pending_count ?? 0),
      failed_count:  Number(s?.failed_count  ?? 0),
    },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page,
    limit,
  };
}

// ── Appointment Earnings ──────────────────────────────────────────────────────

async function getAppointmentEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset    = (page - 1) * limit;
  const commPct   = await fetchCommissionPct();

  const statusCond =
    status === 'paid'      ? `AND a.payment_status = 'paid'` :
    status === 'pending'   ? `AND a.payment_status = 'unpaid'` :
    status === 'refunded'  ? `AND a.payment_status = 'refunded'` : '';

  const searchCond = search
    ? `AND (COALESCE(u.full_name, a.name) LIKE ? OR u.email LIKE ? OR du.full_name LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE a.appointment_source = 'platform' AND (a.payment_method = 'razorpay' OR a.payment_method IS NULL) AND (a.payment_status != 'unpaid' OR a.status IN ('confirmed','completed')) ${statusCond} ${searchCond}`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number;
      client_name: string;
      client_email: string;
      client_avatar: string | null;
      dietitian_name: string;
      appointment_date: string;
      fee: number;
      final_amount: number | null;
      currency: string;
      status: string;
      payment_status: string;
      payment_id: string | null;
      created_at: string;
      plan_id: number | null;
      plan_status: string | null;
      plan_pdf_url: string | null;
      plan_sent_at: string | null;
    }>(
      `SELECT a.id,
              COALESCE(u.full_name, a.name) AS client_name,
              COALESCE(u.email, '')          AS client_email,
              u.avatar_url                   AS client_avatar,
              du.full_name                   AS dietitian_name,
              DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointment_date,
              a.fee, a.final_amount, a.currency,
              a.status, a.payment_status, a.payment_id,
              DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
              dp.id                                           AS plan_id,
              dp.status                                       AS plan_status,
              dp.pdf_url                                      AS plan_pdf_url,
              DATE_FORMAT(dp.sent_at, '%Y-%m-%d %H:%i:%s')   AS plan_sent_at
       FROM appointments a
       LEFT JOIN users u       ON u.id = a.user_id AND u.is_delete = 0
       LEFT JOIN dietitians d  ON d.id = a.dietitian_id
       LEFT JOIN users du      ON du.id = d.user_id AND du.is_delete = 0
       LEFT JOIN diet_plans dp ON dp.id = (
         SELECT id FROM diet_plans WHERE appointment_id = a.id ORDER BY created_at DESC LIMIT 1
       )
       ${baseWhere}
       ORDER BY a.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total
       FROM appointments a
       LEFT JOIN users u       ON u.id = a.user_id AND u.is_delete = 0
       LEFT JOIN dietitians d  ON d.id = a.dietitian_id
       LEFT JOIN users du      ON du.id = d.user_id AND du.is_delete = 0
       ${baseWhere}`,
      searchParams,
    ),
    query<{ gross: number; paid_count: number; pending_count: number; refunded_count: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN a.payment_status = 'paid' THEN COALESCE(a.final_amount, a.fee) ELSE 0 END), 0) AS gross,
         SUM(a.payment_status = 'paid')     AS paid_count,
         SUM(a.payment_status = 'unpaid')   AS pending_count,
         SUM(a.payment_status = 'refunded') AS refunded_count
       FROM appointments a
       LEFT JOIN users u       ON u.id = a.user_id AND u.is_delete = 0
       LEFT JOIN dietitians d  ON d.id = a.dietitian_id
       LEFT JOIN users du      ON du.id = d.user_id AND du.is_delete = 0
       ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s         = summaryRows[0];
  const gross     = Number(s?.gross ?? 0);
  const commission = Math.round(gross * (commPct / 100));

  const transactions = rows.map((r) => {
    const fee        = Number(r.final_amount ?? r.fee);
    const comm       = Math.round(fee * (commPct / 100));
    return {
      ...r,
      fee:                    Number(r.fee),
      final_amount:           r.final_amount !== null ? Number(r.final_amount) : null,
      platform_commission:    comm,
      platform_commission_pct: commPct,
      dietitian_earnings:     fee - comm,
    };
  });

  return {
    summary: {
      platform_commission_pct: commPct,
      total_gross_revenue:     gross,
      platform_commission:     commission,
      dietitian_payouts:       gross - commission,
      paid_count:              Number(s?.paid_count     ?? 0),
      pending_count:           Number(s?.pending_count  ?? 0),
      refunded_count:          Number(s?.refunded_count ?? 0),
    },
    transactions,
    total: Number(countRows[0]?.total ?? 0),
    page,
    limit,
  };
}

// ── Dietitian Registration Fees ───────────────────────────────────────────────

async function getDietitianRegistrationEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'    ? `AND p.status = 'paid'` :
    status === 'pending' ? `AND p.status = 'pending'` :
    status === 'failed'  ? `AND p.status = 'failed'` : '';

  const searchCond = search
    ? `AND (p.email LIKE ? OR p.razorpay_order_id LIKE ? OR p.razorpay_payment_id LIKE ?
           OR COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.fullName')), u.full_name) LIKE ?
           OR COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.phone')), u.phone_number) LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;
  const joins = `FROM dietitian_registration_payments p
    LEFT JOIN dietitians d ON d.id = p.dietitian_id
    LEFT JOIN users u ON u.id = d.user_id AND u.is_delete = 0`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number; name: string | null; phone: string | null; email: string;
      amount: number; status: string; razorpay_order_id: string | null;
      razorpay_payment_id: string | null; payment_verified_at: string | null; created_at: string;
    }>(
      `SELECT p.id,
              COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.fullName')), u.full_name) AS name,
              COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.phone')), u.phone_number) AS phone,
              p.email, p.amount, p.status, p.razorpay_order_id, p.razorpay_payment_id,
              DATE_FORMAT(p.payment_verified_at, '%Y-%m-%d %H:%i:%s') AS payment_verified_at,
              DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       ${joins} ${baseWhere}
       ORDER BY p.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(`SELECT COUNT(*) AS total ${joins} ${baseWhere}`, searchParams),
    query<{ total_revenue: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT COALESCE(SUM(CASE WHEN p.status='paid' THEN p.amount ELSE 0 END),0) AS total_revenue,
              SUM(p.status='paid') AS paid_count, SUM(p.status='pending') AS pending_count,
              SUM(p.status='failed') AS failed_count
       ${joins} ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: { total_revenue: Number(s?.total_revenue ?? 0), paid_count: Number(s?.paid_count ?? 0), pending_count: Number(s?.pending_count ?? 0), failed_count: Number(s?.failed_count ?? 0) },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page, limit,
  };
}

// ── Gym Owner Registration Fees ───────────────────────────────────────────────

async function getGymRegistrationEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'    ? `AND gp.status = 'paid'` :
    status === 'pending' ? `AND gp.status = 'pending'` :
    status === 'failed'  ? `AND gp.status = 'failed'` : '';

  const searchCond = search
    ? `AND (gp.email LIKE ? OR gp.razorpay_order_id LIKE ? OR gp.razorpay_payment_id LIKE ?
           OR COALESCE(go.gym_name, u.full_name) LIKE ? OR u.phone_number LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;
  const joins = `FROM gym_owner_registration_payments gp
    LEFT JOIN gym_owners go ON go.id = gp.gym_owner_id
    LEFT JOIN users u ON u.id = go.user_id AND u.is_delete = 0`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number; name: string | null; phone: string | null; email: string;
      amount: number; status: string; razorpay_order_id: string | null;
      razorpay_payment_id: string | null; payment_verified_at: string | null; created_at: string;
    }>(
      `SELECT gp.id,
              COALESCE(go.gym_name, u.full_name) AS name,
              u.phone_number AS phone,
              gp.email, gp.amount, gp.status, gp.razorpay_order_id, gp.razorpay_payment_id,
              DATE_FORMAT(gp.payment_verified_at, '%Y-%m-%d %H:%i:%s') AS payment_verified_at,
              DATE_FORMAT(gp.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       ${joins} ${baseWhere}
       ORDER BY gp.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(`SELECT COUNT(*) AS total ${joins} ${baseWhere}`, searchParams),
    query<{ total_revenue: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT COALESCE(SUM(CASE WHEN gp.status='paid' THEN gp.amount ELSE 0 END),0) AS total_revenue,
              SUM(gp.status='paid') AS paid_count, SUM(gp.status='pending') AS pending_count,
              SUM(gp.status='failed') AS failed_count
       ${joins} ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: { total_revenue: Number(s?.total_revenue ?? 0), paid_count: Number(s?.paid_count ?? 0), pending_count: Number(s?.pending_count ?? 0), failed_count: Number(s?.failed_count ?? 0) },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page, limit,
  };
}

// ── Course Enrollments ────────────────────────────────────────────────────────

async function getCourseEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'    ? `AND payment_status = 'paid'` :
    status === 'pending' ? `AND payment_status = 'pending'` :
    status === 'failed'  ? `AND payment_status = 'failed'` : '';

  const searchCond = search
    ? `AND (name LIKE ? OR email LIKE ? OR phone LIKE ? OR razorpay_order_id LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number;
      name: string;
      email: string;
      phone: string;
      course_fee: number;
      amount_paid: number | null;
      payment_plan: string;
      emi_installments_paid: number;
      payment_status: string;
      razorpay_order_id: string | null;
      razorpay_payment_id: string | null;
      payment_verified_at: string | null;
      created_at: string;
    }>(
      `SELECT id, name, email, phone, course_fee, amount_paid, payment_plan, emi_installments_paid, payment_status,
              razorpay_order_id, razorpay_payment_id,
              DATE_FORMAT(payment_verified_at, '%Y-%m-%d %H:%i:%s') AS payment_verified_at,
              DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM course_enrollments
       ${baseWhere}
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM course_enrollments ${baseWhere}`,
      searchParams,
    ),
    query<{ total_revenue: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN payment_status IN ('paid', 'emi_partial') THEN COALESCE(amount_paid, course_fee) ELSE 0 END), 0) AS total_revenue,
         SUM(payment_status = 'paid')        AS paid_count,
         SUM(payment_status = 'emi_partial') AS pending_count,
         SUM(payment_status = 'failed')      AS failed_count
       FROM course_enrollments
       ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: {
      total_revenue: Number(s?.total_revenue ?? 0),
      paid_count:    Number(s?.paid_count    ?? 0),
      pending_count: Number(s?.pending_count ?? 0),
      failed_count:  Number(s?.failed_count  ?? 0),
    },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page,
    limit,
  };
}

// ── Dietitian Plan Credit Recharges ──────────────────────────────────────────

async function getDietitianRechargeEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'    ? `AND r.status = 'paid'` :
    status === 'pending' ? `AND r.status = 'pending'` :
    status === 'failed'  ? `AND r.status = 'failed'` : '';

  const searchCond = search
    ? `AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone_number LIKE ? OR r.order_id LIKE ? OR r.payment_id LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;
  const joins = `FROM dietitian_wallet_recharges r
    LEFT JOIN dietitians d ON d.id = r.dietitian_id
    LEFT JOIN users u ON u.id = d.user_id AND u.is_delete = 0`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number; name: string | null; email: string | null; phone: string | null;
      amount: number; credits_added: number; status: string;
      razorpay_order_id: string | null; razorpay_payment_id: string | null;
      payment_verified_at: string | null; created_at: string;
    }>(
      `SELECT r.id, u.full_name AS name, u.email, u.phone_number AS phone,
              r.amount, r.amount AS credits_added, r.status,
              r.order_id AS razorpay_order_id, r.payment_id AS razorpay_payment_id,
              CASE WHEN r.status='paid' THEN DATE_FORMAT(r.updated_at,'%Y-%m-%d %H:%i:%s') ELSE NULL END AS payment_verified_at,
              DATE_FORMAT(r.created_at,'%Y-%m-%d %H:%i:%s') AS created_at
       ${joins} ${baseWhere}
       ORDER BY r.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(`SELECT COUNT(*) AS total ${joins} ${baseWhere}`, searchParams),
    query<{ total_revenue: number; total_credits_sold: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT COALESCE(SUM(CASE WHEN r.status='paid' THEN r.amount ELSE 0 END),0) AS total_revenue,
              COALESCE(SUM(CASE WHEN r.status='paid' THEN r.amount ELSE 0 END),0) AS total_credits_sold,
              SUM(r.status='paid') AS paid_count, SUM(r.status='pending') AS pending_count,
              SUM(r.status='failed') AS failed_count
       ${joins} ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: { total_revenue: Number(s?.total_revenue ?? 0), total_credits_sold: Number(s?.total_credits_sold ?? 0), paid_count: Number(s?.paid_count ?? 0), pending_count: Number(s?.pending_count ?? 0), failed_count: Number(s?.failed_count ?? 0) },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page, limit,
  };
}

// ── Gym Owner Plan Credit Purchases ──────────────────────────────────────────

async function getGymRechargeEarnings(search: string | undefined, status: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const statusCond =
    status === 'paid'    ? `AND p.status = 'paid'` :
    status === 'pending' ? `AND p.status = 'pending'` :
    status === 'failed'  ? `AND p.status = 'failed'` : '';

  const searchCond = search
    ? `AND (COALESCE(go.gym_name, u.full_name) LIKE ? OR u.email LIKE ? OR u.phone_number LIKE ? OR p.razorpay_order_id LIKE ? OR p.razorpay_payment_id LIKE ?)`
    : '';
  const searchParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`] : [];

  const baseWhere = `WHERE 1=1 ${statusCond} ${searchCond}`;
  const joins = `FROM gym_owner_credits_purchases p
    LEFT JOIN gym_owners go ON go.id = p.gym_owner_id
    LEFT JOIN users u ON u.id = go.user_id AND u.is_delete = 0`;

  const [rows, countRows, summaryRows] = await Promise.all([
    query<{
      id: number; name: string | null; email: string | null; phone: string | null;
      amount: number; credits_added: number; status: string;
      razorpay_order_id: string | null; razorpay_payment_id: string | null;
      payment_verified_at: string | null; created_at: string;
    }>(
      `SELECT p.id, COALESCE(go.gym_name, u.full_name) AS name, u.email, u.phone_number AS phone,
              p.amount, p.credits_added, p.status,
              p.razorpay_order_id, p.razorpay_payment_id,
              CASE WHEN p.status='paid' THEN DATE_FORMAT(p.updated_at,'%Y-%m-%d %H:%i:%s') ELSE NULL END AS payment_verified_at,
              DATE_FORMAT(p.created_at,'%Y-%m-%d %H:%i:%s') AS created_at
       ${joins} ${baseWhere}
       ORDER BY p.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      searchParams,
    ),
    query<{ total: number }>(`SELECT COUNT(*) AS total ${joins} ${baseWhere}`, searchParams),
    query<{ total_revenue: number; total_credits_sold: number; paid_count: number; pending_count: number; failed_count: number }>(
      `SELECT COALESCE(SUM(CASE WHEN p.status='paid' THEN p.amount ELSE 0 END),0) AS total_revenue,
              COALESCE(SUM(CASE WHEN p.status='paid' THEN p.credits_added ELSE 0 END),0) AS total_credits_sold,
              SUM(p.status='paid') AS paid_count, SUM(p.status='pending') AS pending_count,
              SUM(p.status='failed') AS failed_count
       ${joins} ${baseWhere}`,
      searchParams,
    ),
  ]);

  const s = summaryRows[0];
  return {
    summary: { total_revenue: Number(s?.total_revenue ?? 0), total_credits_sold: Number(s?.total_credits_sold ?? 0), paid_count: Number(s?.paid_count ?? 0), pending_count: Number(s?.pending_count ?? 0), failed_count: Number(s?.failed_count ?? 0) },
    transactions: rows,
    total: Number(countRows[0]?.total ?? 0),
    page, limit,
  };
}

// ── Controller ────────────────────────────────────────────────────────────────

export const getAdminEarnings = async (req: Request, res: Response) => {
  try {
    const mode   = (req.query.mode   as string) ?? 'diet_plans';
    const status = (req.query.status as string) ?? 'all';
    const search = (req.query.search as string) || undefined;
    const page   = Math.max(1, parseInt(req.query.page   as string) || 1);
    const limit  = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));

    if (!VALID_MODES.includes(mode as EarningMode)) {
      return errorResponse(res, 400, `Invalid mode. Must be one of: ${VALID_MODES.join(', ')}`);
    }

    let data;
    switch (mode) {
      case 'diet_plans':             data = await getDietPlanEarnings(search, status, page, limit);             break;
      case 'appointments':           data = await getAppointmentEarnings(search, status, page, limit);           break;
      case 'dietitian_registration': data = await getDietitianRegistrationEarnings(search, status, page, limit); break;
      case 'gym_registration':       data = await getGymRegistrationEarnings(search, status, page, limit);       break;
      case 'courses':                data = await getCourseEarnings(search, status, page, limit);                break;
      case 'dietitian_recharge':     data = await getDietitianRechargeEarnings(search, status, page, limit);     break;
      case 'gym_recharge':           data = await getGymRechargeEarnings(search, status, page, limit);           break;
    }

    return successResponse(res, 200, 'Earnings fetched successfully', { mode, ...data });
  } catch (err) {
    console.error('Admin earnings error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/dietitians/:id/plan-credits
// Body: { amount: number, description?: string }
export const adminCreditPlanCreditsHandler = async (req: Request, res: Response) => {
  try {
    const dietitianId = Number(req.params.id);
    if (isNaN(dietitianId)) return errorResponse(res, 400, 'Invalid dietitian id');

    const { amount, description } = req.body as { amount?: number; description?: string };

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return errorResponse(res, 400, 'amount is required and must be a positive number');
    }
    if (!Number.isInteger(Number(amount))) {
      return errorResponse(res, 400, 'amount must be a whole number');
    }

    const adminUserId = Number(req.user?.sub);

    // Verify dietitian exists
    const rows = await query<{ id: number; full_name: string }>(
      'SELECT id, full_name FROM dietitians WHERE id = ? LIMIT 1',
      [dietitianId],
    );
    if (!rows[0]) return errorResponse(res, 404, 'Dietitian not found');

    const result = await adminCreditPlanCredits(
      dietitianId,
      Number(amount),
      adminUserId,
      description,
    );

    if (!result.credited) {
      return errorResponse(res, 404, 'Dietitian not found');
    }

    return successResponse(res, 200, 'Plan credits added successfully', {
      dietitian_id:  dietitianId,
      amount_added:  Number(amount),
      plan_credits:  result.new_balance,
    });
  } catch (err) {
    console.error('adminCreditPlanCredits error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/dietitians/:id/earnings-credit
// Body: { amount: number, description?: string }
export const adminCreditEarningsHandler = async (req: Request, res: Response) => {
  try {
    const dietitianId = Number(req.params.id);
    if (isNaN(dietitianId)) return errorResponse(res, 400, 'Invalid dietitian id');

    const { amount, description } = req.body as { amount?: number; description?: string };

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return errorResponse(res, 400, 'amount is required and must be a positive number');
    }
    if (!Number.isInteger(Number(amount))) {
      return errorResponse(res, 400, 'amount must be a whole number');
    }

    const adminUserId = Number(req.user?.sub);

    const rows = await query<{ id: number }>(
      'SELECT id FROM dietitians WHERE id = ? LIMIT 1',
      [dietitianId],
    );
    if (!rows[0]) return errorResponse(res, 404, 'Dietitian not found');

    const result = await adminCreditEarningsWallet(
      dietitianId,
      Number(amount),
      adminUserId,
      description,
    );

    if (!result.credited) {
      return errorResponse(res, 404, 'Dietitian not found');
    }

    return successResponse(res, 200, 'Earnings wallet credited successfully', {
      dietitian_id:      dietitianId,
      amount_added:      Number(amount),
      earnings_balance:  result.new_balance,
    });
  } catch (err) {
    console.error('adminCreditEarnings error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/earnings/registrations/:id/mark-paid
// Manually marks a dietitian registration-fee payment as paid (QR / offline UPI).
// Runs the same flow as the online verify-payment endpoint:
//   1. dietitian_registration_payments → status = 'paid'
//   2. dietitians                      → subscription_status = 'active'
//   3. dietitian_wallet_transactions   → +500 plan_credits registration bonus
export const adminMarkRegistrationPaid = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return errorResponse(res, 400, 'Invalid id');

    const rows = await query<{
      id: number;
      email: string;
      dietitian_id: number | null;
      amount: number;
      status: string;
    }>('SELECT id, email, dietitian_id, amount, status FROM dietitian_registration_payments WHERE id = ? LIMIT 1', [id]);

    if (!rows[0]) return errorResponse(res, 404, 'Registration payment not found');

    const rec = rows[0];
    if (rec.status === 'paid') return errorResponse(res, 409, 'Already marked as paid');
    if (!rec.dietitian_id)    return errorResponse(res, 400, 'No dietitian linked to this payment record');

    await execute(
      `UPDATE dietitian_registration_payments
          SET status              = 'paid',
              razorpay_payment_id = 'manual_admin_completion',
              razorpay_signature  = 'manual_admin_completion',
              payment_verified_at = NOW()
        WHERE id = ? AND status != 'paid'`,
      [rec.id],
    );

    await activateDietitianSubscription(rec.dietitian_id);

    // Verify the dietitian — sets is_verified = 1, removes from pending requests.
    // Guard: only verify if not already verified (avoids overwriting trial/active logic).
    const dietitian = await findDietitianById(rec.dietitian_id);
    if (dietitian && !dietitian.is_verified) {
      await verifyDietitian(rec.dietitian_id);
      if (dietitian.email) {
        const { subject, html, text } = dietitianApprovedEmail(dietitian.full_name ?? '');
        void sendEmail({ to: dietitian.email, subject, html, text })
          .catch((err) => console.error('Dietitian approval email failed:', err));
      }
    }

    const { credited } = await creditRegistrationBonus(rec.dietitian_id);

    return successResponse(res, 200, 'Payment marked as paid successfully', {
      id:                  rec.id,
      dietitian_id:        rec.dietitian_id,
      email:               rec.email,
      amount:              rec.amount,
      status:              'paid',
      bonus_credited:      credited,
    });
  } catch (err) {
    console.error('adminMarkRegistrationPaid error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/earnings/gym-owner-registrations/:id/mark-paid
// Manually marks a gym owner registration payment as paid (QR / offline UPI).
//   1. gym_owner_registration_payments → status = 'paid'
//   2. gym_owners                      → subscription_status = 'active'
export const adminMarkGymOwnerRegistrationPaid = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!id) return errorResponse(res, 400, 'Invalid id');

    const rows = await query<{
      id: number;
      email: string;
      gym_owner_id: number;
      amount: number;
      status: string;
    }>('SELECT id, email, gym_owner_id, amount, status FROM gym_owner_registration_payments WHERE id = ? LIMIT 1', [id]);

    if (!rows[0]) return errorResponse(res, 404, 'Registration payment not found');

    const rec = rows[0];
    if (rec.status === 'paid') return errorResponse(res, 409, 'Already marked as paid');

    await execute(
      `UPDATE gym_owner_registration_payments
          SET status              = 'paid',
              razorpay_payment_id = 'manual_admin_completion',
              razorpay_signature  = 'manual_admin_completion',
              payment_verified_at = NOW()
        WHERE id = ? AND status != 'paid'`,
      [rec.id],
    );

    await activateGymOwnerSubscription(rec.gym_owner_id);

    return successResponse(res, 200, 'Payment marked as paid successfully', {
      id:           rec.id,
      gym_owner_id: rec.gym_owner_id,
      email:        rec.email,
      amount:       rec.amount,
      status:       'paid',
    });
  } catch (err) {
    console.error('adminMarkGymOwnerRegistrationPaid error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
