import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { findUserByEmail, findUserByPhoneNumber, findUserById, checkPassword, updateUser, softDeleteUser, updateUserPassword, getUsersPaginated, createUser } from '../models/User';
import { getDietitiansPaginated, findDietitianById, verifyDietitian, formatDietitianRow, findDietitianByRegistrationNumber, createDietitian } from '../models/Dietitian';
import { query } from '../config/database';
import { env } from '../config/env';
import { successResponse, errorResponse } from '../utils/response';
import { istToUTC } from '../utils/date';

const pad2 = (n: number) => String(n).padStart(2, '0');
import { sendEmail } from '../services/email';
import { dietitianApprovedEmail } from '../services/emails/dietitianApproved';
import { dietitianWelcomeEmail } from '../services/emails/dietitianWelcome';

const generateAccessToken = (userId: number, email: string | null, role: string, tokenVersion: number) => {
  return jwt.sign(
    { sub: userId, email, role, tokenVersion },
    env.JWT_SECRET,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as any,
  );
};

const generateRefreshToken = (userId: number, email: string | null, role: string, tokenVersion: number) => {
  return jwt.sign(
    { sub: userId, email, role, tokenVersion },
    env.JWT_REFRESH_SECRET,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as any,
  );
};

// POST /api/v1/admin/login
// Body: { email, password, user_type }
export const adminLogin = async (req: Request, res: Response) => {
  try {
    const { email, password, user_type } = req.body;

    if (!email || !password || !user_type) {
      return errorResponse(res, 400, 'email, password, and user_type are required');
    }

    if (user_type !== 'admin') {
      return errorResponse(res, 400, 'user_type must be: admin');
    }

    const user = await findUserByEmail(email);

    if (!user || user.role !== 'admin') {
      return errorResponse(res, 401, 'Invalid email or password');
    }

    if (!user.is_active) {
      return errorResponse(res, 403, 'Account is deactivated. Please contact support.');
    }

    const isValid = await checkPassword(password, user.password);
    if (!isValid) {
      return errorResponse(res, 401, 'Invalid email or password');
    }

    const accessToken = generateAccessToken(user.id, user.email, user.role, user.token_version);
    const refreshToken = generateRefreshToken(user.id, user.email, user.role, user.token_version);

    return successResponse(res, 200, 'Login successful', {
      tokens: { accessToken, refreshToken },
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone_code: user.phone_code,
        phone_number: user.phone_number,
        role: user.role,
        avatar_url: user.avatar_url,
      },
    });
  } catch (err) {
    console.error('Admin login error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/refresh-token
// Body: { refreshToken }  (also accepts refresh_token)
// Exchanges a valid refresh token for a fresh access + refresh token pair so the
// admin session stays alive without re-logging in.
export const refreshAdminToken = async (req: Request, res: Response) => {
  try {
    const refreshToken = req.body?.refreshToken ?? req.body?.refresh_token;
    if (!refreshToken) return errorResponse(res, 400, 'refreshToken is required');

    let payload: { sub: string; email: string | null; role: string; tokenVersion?: number };
    try {
      payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as typeof payload;
    } catch {
      return errorResponse(res, 401, 'Invalid or expired refresh token');
    }

    const user = await findUserById(Number(payload.sub));
    if (!user || user.role !== 'admin') return errorResponse(res, 401, 'Invalid refresh token');
    if (!user.is_active) return errorResponse(res, 403, 'Account is deactivated. Please contact support.');

    if ((payload.tokenVersion ?? 0) !== user.token_version) {
      return errorResponse(res, 401, 'Session expired. Please log in again.');
    }

    const accessToken = generateAccessToken(user.id, user.email, user.role, user.token_version);
    const newRefreshToken = generateRefreshToken(user.id, user.email, user.role, user.token_version);

    return successResponse(res, 200, 'Token refreshed', {
      tokens: { accessToken, refreshToken: newRefreshToken },
    });
  } catch (err) {
    console.error('Refresh admin token error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/dietitians?page=1&limit=10&search=&status=active|blocked&startDate=&endDate=&sortBy=full_name|created_at&sortOrder=asc|desc
export const getDietitianList = async (req: Request, res: Response) => {
  try {
    const page      = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit     = Math.min(10000, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search    = (req.query.search    as string | undefined)?.trim() || undefined;
    const status    = req.query.status    as string | undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate   = req.query.endDate   as string | undefined;
    const sortBy    = req.query.sortBy    as string | undefined;
    const sortOrder = req.query.sortOrder as string | undefined;

    const { rows, total } = await getDietitiansPaginated({ page, limit, is_verified: 1, search, status, startDate, endDate, sortBy, sortOrder });
    const totalPages = Math.ceil(total / limit);

    return successResponse(
      res,
      200,
      'Dietitians fetched successfully',
      rows.map(formatDietitianRow),
      { page, limit, total, totalPages },
    );
  } catch (err) {
    console.error('Get dietitian list error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/dietitian-requests?page=1&limit=10&search=&status=active|blocked&startDate=&endDate=&sortBy=full_name|created_at&sortOrder=asc|desc
export const getDietitianRequests = async (req: Request, res: Response) => {
  try {
    const page      = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit     = Math.min(10000, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search    = (req.query.search    as string | undefined)?.trim() || undefined;
    const status    = req.query.status    as string | undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate   = req.query.endDate   as string | undefined;
    const sortBy    = req.query.sortBy    as string | undefined;
    const sortOrder = req.query.sortOrder as string | undefined;

    const { rows, total } = await getDietitiansPaginated({ page, limit, is_verified: 0, subscriptionStatus: 'active', search, status, startDate, endDate, sortBy, sortOrder });
    const totalPages = Math.ceil(total / limit);

    return successResponse(
      res,
      200,
      'Dietitian requests fetched successfully',
      rows.map(formatDietitianRow),
      { page, limit, total, totalPages },
    );
  } catch (err) {
    console.error('Get dietitian requests error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/dietitian/:id
export const getDietitianDetails = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (!id || isNaN(id)) return errorResponse(res, 400, 'Invalid dietitian id');

    const dietitian = await findDietitianById(id);
    if (!dietitian) return errorResponse(res, 404, 'Dietitian not found');

    return successResponse(res, 200, 'Dietitian details fetched successfully', formatDietitianRow(dietitian));
  } catch (err) {
    console.error('Get dietitian details error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/toggle-block-dietitian
// Body: { dietitian_id }
export const toggleBlockDietitian = async (req: Request, res: Response) => {
  try {
    const { dietitian_id } = req.body;
    if (!dietitian_id) return errorResponse(res, 400, 'dietitian_id is required');

    const dietitian = await findDietitianById(dietitian_id);
    if (!dietitian) return errorResponse(res, 404, 'Dietitian not found');

    const user = await findUserById(dietitian.user_id);
    if (!user) return errorResponse(res, 404, 'Associated user not found');

    const updated = await updateUser(user.id, { is_active: !user.is_active });

    return successResponse(res, 200, `Dietitian ${updated?.is_active ? 'unblocked' : 'blocked'} successfully`, {
      dietitian_id,
      user_id: user.id,
      is_active: updated?.is_active,
    });
  } catch (err) {
    console.error('Toggle block dietitian error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/delete-dietitian
// Body: { dietitian_id }
export const deleteDietitian = async (req: Request, res: Response) => {
  try {
    const { dietitian_id } = req.body;
    if (!dietitian_id) return errorResponse(res, 400, 'dietitian_id is required');

    const dietitian = await findDietitianById(dietitian_id);
    if (!dietitian) return errorResponse(res, 404, 'Dietitian not found');

    await softDeleteUser(dietitian.user_id);

    return successResponse(res, 200, 'Dietitian deleted successfully');
  } catch (err) {
    console.error('Delete dietitian error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/existing-users?page=1&limit=10&search=&status=active|blocked&startDate=&endDate=&sortBy=&sortOrder=
export const getUserList = async (req: Request, res: Response) => {
  try {
    const page      = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit     = Math.min(10000, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search    = (req.query.search    as string | undefined)?.trim() || undefined;
    const status    = req.query.status    as string | undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate   = req.query.endDate   as string | undefined;
    const sortBy    = req.query.sortBy    as string | undefined;
    const sortOrder = req.query.sortOrder as string | undefined;

    const { rows, total } = await getUsersPaginated({ page, limit, search, status, startDate, endDate, sortBy, sortOrder });
    const totalPages = Math.ceil(total / limit);

    return successResponse(res, 200, 'Users fetched successfully', rows, { page, limit, total, totalPages });
  } catch (err) {
    console.error('Get user list error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/user/:id
export const getUserDetails = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    if (!id || isNaN(id)) return errorResponse(res, 400, 'Invalid user id');

    const user = await findUserById(id);
    if (!user) return errorResponse(res, 404, 'User not found');
    if (user.role !== 'user') return errorResponse(res, 400, 'This endpoint is for regular users only');

    const { password: _, is_delete: __, ...safeUser } = user as any;

    return successResponse(res, 200, 'User details fetched successfully', safeUser);
  } catch (err) {
    console.error('Get user details error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/toggle-block-user
// Body: { user_id }
export const toggleBlockUser = async (req: Request, res: Response) => {
  try {
    const { user_id } = req.body;
    if (!user_id) return errorResponse(res, 400, 'user_id is required');

    const user = await findUserById(user_id);
    if (!user) return errorResponse(res, 404, 'User not found');
    if (user.role !== 'user') return errorResponse(res, 400, 'User is not a regular user');

    const updated = await updateUser(user_id, { is_active: !user.is_active });

    return successResponse(res, 200, `User ${updated?.is_active ? 'unblocked' : 'blocked'} successfully`, {
      user_id,
      is_active: updated?.is_active,
    });
  } catch (err) {
    console.error('Toggle block user error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/delete-user
// Body: { user_id }
export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { user_id } = req.body;
    if (!user_id) return errorResponse(res, 400, 'user_id is required');

    const user = await findUserById(user_id);
    if (!user) return errorResponse(res, 404, 'User not found');
    if (user.role !== 'user') return errorResponse(res, 400, 'User is not a regular user');

    await softDeleteUser(user_id);

    return successResponse(res, 200, 'User deleted successfully');
  } catch (err) {
    console.error('Delete user error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/dietitians/verify
// Body: { dietitian_id }
export const verifyDietitianHandler = async (req: Request, res: Response) => {
  try {
    const { dietitian_id } = req.body;
    if (!dietitian_id) return errorResponse(res, 400, 'dietitian_id is required');

    const dietitian = await findDietitianById(dietitian_id);
    if (!dietitian) return errorResponse(res, 404, 'Dietitian not found');

    if (dietitian.is_verified) {
      return errorResponse(res, 400, 'Dietitian is already verified');
    }

    await verifyDietitian(dietitian_id);

    // Fire-and-forget approval email; a mail failure must not fail the request.
    if (dietitian.email) {
      const { subject, html, text } = dietitianApprovedEmail(dietitian.full_name ?? '');
      void sendEmail({ to: dietitian.email, subject, html, text }).catch((mailErr) => {
        console.error('Dietitian approval email failed:', mailErr);
      });
    }

    return successResponse(res, 200, 'Dietitian verified successfully', { dietitian_id, is_verified: true });
  } catch (err) {
    console.error('Verify dietitian error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};


// GET /api/v1/admin/profile
export const getAdminProfile = async (req: Request, res: Response) => {
  try {
    const adminId = parseInt(req.user!.sub);
    const admin = await findUserById(adminId);
    if (!admin) return errorResponse(res, 404, 'Admin not found');

    const { password: _, is_delete: __, ...safeAdmin } = admin as any;

    return successResponse(res, 200, 'Profile fetched successfully', safeAdmin);
  } catch (err) {
    console.error('Get admin profile error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/change-password
// Body: { current_password, new_password }
export const changeAdminPassword = async (req: Request, res: Response) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return errorResponse(res, 400, 'current_password and new_password are required');
    }

    if (new_password.length < 6) {
      return errorResponse(res, 400, 'new_password must be at least 6 characters');
    }

    if (current_password === new_password) {
      return errorResponse(res, 400, 'new_password must be different from current_password');
    }

    const adminId = parseInt(req.user!.sub);
    const admin = await findUserById(adminId);
    if (!admin) return errorResponse(res, 404, 'Admin not found');

    const isValid = await checkPassword(current_password, admin.password);
    if (!isValid) return errorResponse(res, 401, 'Current password is incorrect');

    await updateUserPassword(adminId, new_password);

    return successResponse(res, 200, 'Password changed successfully');
  } catch (err) {
    console.error('Change admin password error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── Dashboard helpers ─────────────────────────────────────────────────────────

interface DateRange {
  current: { from: string; to: string };
  prev:    { from: string; to: string };
}

const buildDateRange = (from?: string, to?: string): DateRange | null => {
  if (!from || !to) return null;
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);

  // Pure UTC arithmetic avoids local-timezone skew when computing the prev period
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs   = Date.UTC(ty, tm - 1, td);
  const days   = Math.round((toMs - fromMs) / 86_400_000) + 1;

  const prevToMs   = fromMs - 86_400_000;
  const prevFromMs = fromMs - days * 86_400_000;

  const fmtUTCDate = (ms: number): string => {
    const u = new Date(ms);
    return `${u.getUTCFullYear()}-${pad2(u.getUTCMonth() + 1)}-${pad2(u.getUTCDate())}`;
  };

  return {
    current: { from: istToUTC(from,                false), to: istToUTC(to,                 true) },
    prev:    { from: istToUTC(fmtUTCDate(prevFromMs), false), to: istToUTC(fmtUTCDate(prevToMs), true) },
  };
};

const pctChange = (cur: number, prev: number): { percent: number; direction: 'up' | 'down' } => {
  if (prev === 0) return { percent: cur > 0 ? 100 : 0, direction: 'up' };
  const pct = ((cur - prev) / prev) * 100;
  return { percent: Math.abs(parseFloat(pct.toFixed(1))), direction: pct >= 0 ? 'up' : 'down' };
};

const fmtPeriodLabel = (period: string, grpKey: string, weekStart?: string): string => {
  if (period === 'daily') {
    const d = new Date(`${grpKey}T00:00:00`);
    return `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}`;
  }
  if (period === 'weekly' && weekStart) {
    const s = new Date(`${weekStart}T00:00:00`);
    const e = new Date(s); e.setDate(s.getDate() + 6);
    const fd = (d: Date) => `${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}`;
    return `${fd(s)}–${fd(e)}`;
  }
  if (period === 'monthly') {
    const [y, m] = grpKey.split('-');
    const d = new Date(Number(y), Number(m) - 1, 1);
    return `${d.toLocaleString('en', { month: 'short' })} ${y}`;
  }
  return grpKey; // quarterly ("2025-Q2") and yearly ("2025") returned as-is
};

// ── 1. Dashboard Summary Stats ────────────────────────────────────────────────

// GET /api/v1/admin/dashboard-stats?from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const range = buildDateRange(from, to);

    // created_at is a DATETIME column → use UTC-converted datetime strings
    const curFilter = range ? 'AND created_at BETWEEN ? AND ?' : '';
    const curP      = range ? [range.current.from, range.current.to] : [];
    const prevP     = range ? [range.prev.from,    range.prev.to]    : [];

    // appointment_date is a DATETIME column storing IST midnight values →
    // compare with raw ISO date strings (same logic as getDashboardConsultations)
    const hasRange        = !!(from && to);
    const apptDateFilter  = hasRange ? 'AND appointment_date BETWEEN ? AND ?' : '';
    const apptCurP: string[]  = hasRange ? [from!, to!] : [];

    // prev period raw date strings for appointment_date comparison
    let apptPrevP: string[] = [];
    if (hasRange) {
      const [fy, fm, fd] = from!.split('-').map(Number);
      const [ty, tm, td] = to!.split('-').map(Number);
      const fromMs     = Date.UTC(fy, fm - 1, fd);
      const toMs       = Date.UTC(ty, tm - 1, td);
      const days       = Math.round((toMs - fromMs) / 86_400_000) + 1;
      const prevToMs   = fromMs - 86_400_000;
      const prevFromMs = fromMs - days * 86_400_000;
      const fmtDate    = (ms: number) => {
        const u = new Date(ms);
        return `${u.getUTCFullYear()}-${pad2(u.getUTCMonth() + 1)}-${pad2(u.getUTCDate())}`;
      };
      apptPrevP = [fmtDate(prevFromMs), fmtDate(prevToMs)];
    }

    // Same filter as the Consultations Overview graph
    const consultFilter = "appointment_source = 'platform' AND session_type = 'video_call' AND payment_status = 'paid' AND status != 'cancelled'";

    const [usersData, dietitiansData, gymOwnersData, consultationsData, revenueData, dietChartsData] = await Promise.all([
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM users WHERE role = 'user' AND is_delete = 0 ${curFilter}`, curP),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM dietitians WHERE subscription_status = 'active' ${curFilter}`, curP),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM gym_owners WHERE subscription_status = 'active' ${curFilter}`, curP),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM appointments WHERE ${consultFilter} ${apptDateFilter}`, apptCurP),
      query<{ total: number }>(
        `SELECT (
           COALESCE((SELECT SUM(COALESCE(final_amount, amount)) FROM payments WHERE status = 'paid' AND diet_form_id IS NOT NULL ${curFilter}), 0) +
           COALESCE((SELECT SUM(amount) FROM dietitian_registration_payments WHERE status = 'paid' ${curFilter}), 0) +
           COALESCE((SELECT SUM(COALESCE(final_amount, fee)) FROM appointments WHERE payment_status = 'paid' AND appointment_source = 'platform' AND session_type IN ('video_call', 'in_person') AND (payment_method = 'razorpay' OR payment_method IS NULL) ${curFilter}), 0)
         ) AS total`,
        [...curP, ...curP, ...curP],
      ),
      query<{ plan_type: number; cnt: number }>(
        `SELECT df.plan_type, COUNT(*) AS cnt
           FROM diet_forms df
           INNER JOIN payments p ON p.diet_form_id = df.id AND p.status = 'paid'
          WHERE 1=1 ${curFilter.replace('created_at', 'p.created_at')}
          GROUP BY df.plan_type`, curP),
    ]);

    const totalUsers         = Number(usersData[0]?.total         ?? 0);
    const totalDietitians    = Number(dietitiansData[0]?.total    ?? 0);
    const totalGymOwners     = Number(gymOwnersData[0]?.total     ?? 0);
    const totalConsultations = Number(consultationsData[0]?.total ?? 0);
    const totalRevenue       = Number(revenueData[0]?.total       ?? 0);

    const byPlan: Record<string, number> = { '1': 0, '2': 0, '3': 0 };
    let totalDietCharts = 0;
    for (const row of dietChartsData) {
      byPlan[String(row.plan_type)] = Number(row.cnt);
      totalDietCharts += Number(row.cnt);
    }

    let changes = null;
    if (range) {
      const prevFilter = 'AND created_at BETWEEN ? AND ?';
      const [pu, pd, pgo, pc, pr, pdc] = await Promise.all([
        query<{ total: number }>(`SELECT COUNT(*) AS total FROM users WHERE role = 'user' AND is_delete = 0 ${prevFilter}`, prevP),
        query<{ total: number }>(`SELECT COUNT(*) AS total FROM dietitians WHERE subscription_status = 'active' ${prevFilter}`, prevP),
        query<{ total: number }>(`SELECT COUNT(*) AS total FROM gym_owners WHERE subscription_status = 'active' ${prevFilter}`, prevP),
        query<{ total: number }>(`SELECT COUNT(*) AS total FROM appointments WHERE ${consultFilter} AND appointment_date BETWEEN ? AND ?`, apptPrevP),
        query<{ total: number }>(
          `SELECT (
             COALESCE((SELECT SUM(COALESCE(final_amount, amount)) FROM payments WHERE status = 'paid' AND diet_form_id IS NOT NULL ${prevFilter}), 0) +
             COALESCE((SELECT SUM(amount) FROM dietitian_registration_payments WHERE status = 'paid' ${prevFilter}), 0) +
             COALESCE((SELECT SUM(COALESCE(final_amount, fee)) FROM appointments WHERE payment_status = 'paid' AND appointment_source = 'platform' AND session_type IN ('video_call', 'in_person') AND (payment_method = 'razorpay' OR payment_method IS NULL) ${prevFilter}), 0)
           ) AS total`,
          [...prevP, ...prevP, ...prevP],
        ),
        query<{ total: number }>(
          `SELECT COUNT(*) AS total
             FROM diet_forms df
             INNER JOIN payments p ON p.diet_form_id = df.id AND p.status = 'paid'
            WHERE p.created_at BETWEEN ? AND ?`, prevP),
      ]);
      changes = {
        totalUsers:         pctChange(totalUsers,         Number(pu[0]?.total  ?? 0)),
        totalDietitians:    pctChange(totalDietitians,    Number(pd[0]?.total  ?? 0)),
        totalGymOwners:     pctChange(totalGymOwners,     Number(pgo[0]?.total ?? 0)),
        totalConsultations: pctChange(totalConsultations, Number(pc[0]?.total  ?? 0)),
        totalRevenue:       pctChange(totalRevenue,       Number(pr[0]?.total  ?? 0)),
        dietChartRequests:  pctChange(totalDietCharts,    Number(pdc[0]?.total ?? 0)),
      };
    }

    return successResponse(res, 200, 'Dashboard stats fetched successfully', {
      totalUsers,
      totalDietitians,
      totalGymOwners,
      totalConsultations,
      totalRevenue,
      dietChartRequests: { total: totalDietCharts, byPlan },
      changes,
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 2. Revenue Overview Chart ─────────────────────────────────────────────────

// GET /api/v1/admin/dashboard-revenue?from=YYYY-MM-DD&to=YYYY-MM-DD&period=daily|weekly|monthly
export const getDashboardRevenue = async (req: Request, res: Response) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const period = ['daily', 'weekly', 'monthly'].includes(req.query.period as string)
      ? (req.query.period as string) : 'daily';
    const range = buildDateRange(from, to);

    const dateFilter = range ? 'AND created_at BETWEEN ? AND ?' : '';
    const curP  = range ? [range.current.from, range.current.to] : [];
    const prevP = range ? [range.prev.from,    range.prev.to]    : [];

    // All revenue sources — order defines the column positions in the breakdown
    const sources = [
      { col: 'diet_plan',          table: 'payments',                        amtExpr: 'COALESCE(final_amount, amount)',        cond: "status = 'paid' AND diet_form_id IS NOT NULL" },
      { col: 'appointment',        table: 'appointments',                    amtExpr: 'COALESCE(final_amount, fee)',            cond: "payment_status = 'paid' AND appointment_source = 'platform' AND session_type IN ('video_call', 'in_person') AND (payment_method = 'razorpay' OR payment_method IS NULL)" },
      { col: 'dietitian_reg',      table: 'dietitian_registration_payments', amtExpr: 'amount',                                cond: "status = 'paid'" },
      { col: 'gym_reg',            table: 'gym_owner_registration_payments', amtExpr: 'amount',                                cond: "status = 'paid'" },
      { col: 'dietitian_recharge', table: 'dietitian_wallet_recharges',      amtExpr: 'amount',                                cond: "status = 'paid'" },
      { col: 'gym_recharge',       table: 'gym_owner_credits_purchases',     amtExpr: 'amount',                                cond: "status = 'paid'" },
      { col: 'courses',            table: 'course_enrollments',              amtExpr: 'COALESCE(amount_paid, course_fee)',      cond: "payment_status = 'paid'" },
    ];

    // Build grouping expressions for IST bucketing
    const ist = "CONVERT_TZ(created_at, '+00:00', '+05:30')";
    let grpExpr: string, grpBy: string, weekStartSel = '', outerWeekSel = '';
    if (period === 'weekly') {
      grpExpr      = `CAST(YEARWEEK(${ist}, 1) AS CHAR)`;
      grpBy        = `YEARWEEK(${ist}, 1)`;
      weekStartSel = `, DATE_FORMAT(MIN(${ist}), '%Y-%m-%d') AS week_start`;
      outerWeekSel = ', MIN(week_start) AS week_start';
    } else if (period === 'monthly') {
      grpExpr = `DATE_FORMAT(${ist}, '%Y-%m')`;
      grpBy   = `DATE_FORMAT(${ist}, '%Y-%m')`;
    } else {
      grpExpr = `DATE_FORMAT(${ist}, '%Y-%m-%d')`;
      grpBy   = `DATE(${ist})`;
    }

    // Each UNION member contributes one category; all others are 0
    const cols = sources.map(s => s.col);
    const innerQueries = sources.map((s, i) => {
      const catCols = cols.map((col, j) =>
        j === i ? `COALESCE(SUM(${s.amtExpr}), 0) AS ${col}` : `0 AS ${col}`
      ).join(', ');
      return `SELECT ${grpExpr} AS grp_key${weekStartSel}, ${catCols}
              FROM ${s.table} WHERE ${s.cond} ${dateFilter}
              GROUP BY ${grpBy}`;
    });

    const outerCols    = cols.map(c => `SUM(${c}) AS ${c}`).join(', ');
    const outerRevenue = cols.map(c => `SUM(${c})`).join(' + ');
    const chartSQL = `
      SELECT grp_key${outerWeekSel}, ${outerCols}, (${outerRevenue}) AS revenue
      FROM (${innerQueries.join(' UNION ALL ')}) combined
      GROUP BY grp_key ORDER BY grp_key ASC`;

    // Total and prev-period totals (scalar subquery per source)
    const totalSubs = sources.map(s => `COALESCE((SELECT SUM(${s.amtExpr}) FROM ${s.table} WHERE ${s.cond} ${dateFilter}), 0)`);
    const prevSubs  = sources.map(s => `COALESCE((SELECT SUM(${s.amtExpr}) FROM ${s.table} WHERE ${s.cond} AND created_at BETWEEN ? AND ?), 0)`);

    interface RevRow {
      grp_key: string; week_start?: string; revenue: number;
      diet_plan: number; appointment: number; dietitian_reg: number;
      gym_reg: number; dietitian_recharge: number; gym_recharge: number; courses: number;
    }

    const [chartRows, totalData, prevData] = await Promise.all([
      query<RevRow>(chartSQL, sources.flatMap(() => curP)),
      query<{ total: number }>(`SELECT (${totalSubs.join(' + ')}) AS total`, sources.flatMap(() => curP)),
      range
        ? query<{ total: number }>(`SELECT (${prevSubs.join(' + ')}) AS total`, sources.flatMap(() => prevP))
        : Promise.resolve([{ total: 0 }]),
    ]);

    const total     = Number(totalData[0]?.total ?? 0);
    const prevTotal = Number(prevData[0]?.total  ?? 0);

    return successResponse(res, 200, 'Dashboard revenue fetched successfully', {
      total,
      change: range ? pctChange(total, prevTotal) : null,
      data: chartRows.map(r => ({
        label:              fmtPeriodLabel(period, r.grp_key, r.week_start),
        revenue:            Number(r.revenue),
        diet_plan:          Number(r.diet_plan),
        appointment:        Number(r.appointment),
        dietitian_reg:      Number(r.dietitian_reg),
        gym_reg:            Number(r.gym_reg),
        dietitian_recharge: Number(r.dietitian_recharge),
        gym_recharge:       Number(r.gym_recharge),
        courses:            Number(r.courses),
      })),
    });
  } catch (err) {
    console.error('Dashboard revenue error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 3. User Growth Chart ──────────────────────────────────────────────────────

// GET /api/v1/admin/dashboard-user-growth?from=YYYY-MM-DD&to=YYYY-MM-DD&period=weekly|monthly|quarterly|yearly
export const getDashboardUserGrowth = async (req: Request, res: Response) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const period       = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'].includes(req.query.period as string)
      ? (req.query.period as string) : 'monthly';
    const range = buildDateRange(from, to);

    const dateFilter = range ? 'AND created_at BETWEEN ? AND ?' : '';
    const curP       = range ? [range.current.from, range.current.to] : [];
    const prevP      = range ? [range.prev.from,    range.prev.to]    : [];

    interface GrowthRow { grp_key: string; week_start?: string; newUsers: number; }

    // Group by IST date so chart buckets match the admin's IST day/week/month.
    // created_at is stored in UTC → CONVERT_TZ shifts it to IST before grouping.
    let chartSQL: string;
    if (period === 'daily') {
      chartSQL = `
        SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m-%d') AS grp_key,
               COUNT(*) AS newUsers
          FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}
         GROUP BY DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))
         ORDER BY grp_key ASC`;
    } else if (period === 'weekly') {
      chartSQL = `
        SELECT CAST(YEARWEEK(CONVERT_TZ(created_at, '+00:00', '+05:30'), 1) AS CHAR) AS grp_key,
               DATE_FORMAT(MIN(CONVERT_TZ(created_at, '+00:00', '+05:30')), '%Y-%m-%d') AS week_start,
               COUNT(*) AS newUsers
          FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}
         GROUP BY YEARWEEK(CONVERT_TZ(created_at, '+00:00', '+05:30'), 1)
         ORDER BY YEARWEEK(CONVERT_TZ(created_at, '+00:00', '+05:30'), 1) ASC`;
    } else if (period === 'quarterly') {
      chartSQL = `
        SELECT CONCAT(YEAR(CONVERT_TZ(created_at, '+00:00', '+05:30')), '-Q', QUARTER(CONVERT_TZ(created_at, '+00:00', '+05:30'))) AS grp_key,
               COUNT(*) AS newUsers
          FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}
         GROUP BY YEAR(CONVERT_TZ(created_at, '+00:00', '+05:30')), QUARTER(CONVERT_TZ(created_at, '+00:00', '+05:30'))
         ORDER BY YEAR(CONVERT_TZ(created_at, '+00:00', '+05:30')) ASC, QUARTER(CONVERT_TZ(created_at, '+00:00', '+05:30')) ASC`;
    } else if (period === 'yearly') {
      chartSQL = `
        SELECT CAST(YEAR(CONVERT_TZ(created_at, '+00:00', '+05:30')) AS CHAR) AS grp_key,
               COUNT(*) AS newUsers
          FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}
         GROUP BY YEAR(CONVERT_TZ(created_at, '+00:00', '+05:30'))
         ORDER BY grp_key ASC`;
    } else {
      chartSQL = `
        SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m') AS grp_key,
               COUNT(*) AS newUsers
          FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}
         GROUP BY DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m')
         ORDER BY grp_key ASC`;
    }

    const [chartRows, totalData, prevData] = await Promise.all([
      query<GrowthRow>(chartSQL, curP),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM users WHERE role = 'user' AND is_delete = 0 ${dateFilter}`, curP),
      range
        ? query<{ total: number }>(`SELECT COUNT(*) AS total FROM users WHERE role = 'user' AND is_delete = 0 AND created_at BETWEEN ? AND ?`, prevP)
        : Promise.resolve([{ total: 0 }]),
    ]);

    const total     = Number(totalData[0]?.total ?? 0);
    const prevTotal = Number(prevData[0]?.total  ?? 0);

    return successResponse(res, 200, 'Dashboard user growth fetched successfully', {
      total,
      change: range ? pctChange(total, prevTotal) : null,
      data: chartRows.map(r => ({ label: fmtPeriodLabel(period, r.grp_key, r.week_start), newUsers: Number(r.newUsers) })),
    });
  } catch (err) {
    console.error('Dashboard user growth error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 4. Consultations Overview Chart ──────────────────────────────────────────

// GET /api/v1/admin/dashboard-consultations?from=YYYY-MM-DD&to=YYYY-MM-DD&period=daily|weekly
export const getDashboardConsultations = async (req: Request, res: Response) => {
  try {
    const { from, to } = req.query as { from?: string; to?: string };
    const period       = ['daily', 'weekly', 'monthly'].includes(req.query.period as string)
      ? (req.query.period as string) : 'daily';

    // appointment_date is a DATE column (IST dates stored as-is, not UTC DATETIME).
    // Compare directly with raw ISO date strings — no UTC conversion needed.
    const hasRange   = !!(from && to);
    const dateFilter = hasRange ? 'AND appointment_date BETWEEN ? AND ?' : '';
    const curP: string[] = hasRange ? [from!, to!] : [];

    // Compute prev period as raw ISO date strings
    let prevP: string[] = [];
    if (hasRange) {
      const [fy, fm, fd] = from!.split('-').map(Number);
      const [ty, tm, td] = to!.split('-').map(Number);
      const fromMs     = Date.UTC(fy, fm - 1, fd);
      const toMs       = Date.UTC(ty, tm - 1, td);
      const days       = Math.round((toMs - fromMs) / 86_400_000) + 1;
      const prevToMs   = fromMs - 86_400_000;
      const prevFromMs = fromMs - days * 86_400_000;
      const fmtDate    = (ms: number) => {
        const u = new Date(ms);
        return `${u.getUTCFullYear()}-${pad2(u.getUTCMonth() + 1)}-${pad2(u.getUTCDate())}`;
      };
      prevP = [fmtDate(prevFromMs), fmtDate(prevToMs)];
    }

    // Only paid, non-cancelled online video-call appointments
    const baseFilter = "appointment_source = 'platform' AND session_type = 'video_call' AND payment_status = 'paid' AND status != 'cancelled'";

    interface ConsRow { grp_key: string; week_start?: string; count: number; }

    let chartSQL: string;
    if (period === 'weekly') {
      chartSQL = `SELECT CAST(YEARWEEK(appointment_date, 1) AS CHAR) AS grp_key,
                         DATE_FORMAT(MIN(appointment_date), '%Y-%m-%d') AS week_start,
                         COUNT(*) AS count
                    FROM appointments WHERE ${baseFilter} ${dateFilter}
                   GROUP BY YEARWEEK(appointment_date, 1)
                   ORDER BY YEARWEEK(appointment_date, 1) ASC`;
    } else if (period === 'monthly') {
      chartSQL = `SELECT DATE_FORMAT(appointment_date, '%Y-%m') AS grp_key,
                         COUNT(*) AS count
                    FROM appointments WHERE ${baseFilter} ${dateFilter}
                   GROUP BY DATE_FORMAT(appointment_date, '%Y-%m')
                   ORDER BY grp_key ASC`;
    } else {
      chartSQL = `SELECT DATE_FORMAT(appointment_date, '%Y-%m-%d') AS grp_key,
                         COUNT(*) AS count
                    FROM appointments WHERE ${baseFilter} ${dateFilter}
                   GROUP BY DATE(appointment_date)
                   ORDER BY grp_key ASC`;
    }

    const [chartRows, totalData, prevData, breakdownData] = await Promise.all([
      query<ConsRow>(chartSQL, curP),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM appointments WHERE ${baseFilter} ${dateFilter}`, curP),
      hasRange
        ? query<{ total: number }>(`SELECT COUNT(*) AS total FROM appointments WHERE ${baseFilter} AND appointment_date BETWEEN ? AND ?`, prevP)
        : Promise.resolve([{ total: 0 }]),
      query<{ status: string; cnt: number }>(
        `SELECT status, COUNT(*) AS cnt FROM appointments WHERE ${baseFilter} ${dateFilter} GROUP BY status`,
        curP,
      ),
    ]);

    const total     = Number(totalData[0]?.total ?? 0);
    const prevTotal = Number(prevData[0]?.total  ?? 0);

    const statusMap: Record<string, number> = {};
    for (const row of breakdownData) statusMap[row.status] = Number(row.cnt);
    // missed = paid session that wasn't attended — counts as completed from revenue perspective
    const completed = (statusMap['completed'] ?? 0) + (statusMap['missed'] ?? 0);
    const scheduled = (statusMap['pending'] ?? 0) + (statusMap['confirmed'] ?? 0);
    const bdTotal   = completed + scheduled;
    const safePct   = (n: number) => bdTotal === 0 ? 0 : parseFloat(((n / bdTotal) * 100).toFixed(1));

    return successResponse(res, 200, 'Dashboard consultations fetched successfully', {
      total,
      change: hasRange ? pctChange(total, prevTotal) : null,
      data: chartRows.map(r => ({ label: fmtPeriodLabel(period, r.grp_key, r.week_start), count: Number(r.count) })),
      breakdown: {
        completed: { count: completed, percent: safePct(completed) },
        scheduled: { count: scheduled, percent: safePct(scheduled) },
      },
    });
  } catch (err) {
    console.error('Dashboard consultations error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 6. Appointment Stats (dashboard pie widget) ───────────────────────────────

// GET /api/v1/admin/dashboard-appointment-stats?from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardAppointmentStats = async (req: Request, res: Response) => {
  try {
    const from = req.query.from as string | undefined;
    const to   = req.query.to   as string | undefined;

    // Filter by appointment_date (when the appointment is scheduled), not created_at
    const dateFilter = from && to ? 'AND a.appointment_date BETWEEN ? AND ?' : '';
    const params     = from && to ? [from, to] : [];

    const rows = await query<{
      online_count:    number; online_revenue:    number;
      offline_count:   number; offline_revenue:   number;
      admin_count:     number; admin_revenue:     number;
      completed_count: number; completed_revenue: number;
    }>(
      `SELECT
         COALESCE(SUM(a.appointment_source = 'platform' AND a.payment_status = 'paid' AND (a.payment_method = 'razorpay' OR a.payment_method IS NULL)), 0)            AS online_count,
         COALESCE(SUM(CASE WHEN a.appointment_source = 'platform' AND a.payment_status = 'paid' AND (a.payment_method = 'razorpay' OR a.payment_method IS NULL) THEN COALESCE(a.final_amount, a.fee) ELSE 0 END), 0) AS online_revenue,
         COALESCE(SUM(a.appointment_source = 'dietitian'), 0)                                                                                                          AS offline_count,
         COALESCE(SUM(CASE WHEN a.appointment_source = 'dietitian' AND a.payment_status = 'paid' THEN COALESCE(a.final_amount, a.fee) ELSE 0 END), 0)                 AS offline_revenue,
         COALESCE(SUM(a.appointment_source = 'admin'), 0)                                                                                                              AS admin_count,
         COALESCE(SUM(CASE WHEN a.appointment_source = 'admin' AND a.payment_status = 'paid' THEN COALESCE(a.final_amount, a.fee) ELSE 0 END), 0)                     AS admin_revenue,
         COALESCE(SUM(a.status = 'completed'), 0)                                                                                                                      AS completed_count,
         COALESCE(SUM(CASE WHEN a.status = 'completed' AND a.payment_status = 'paid' THEN COALESCE(a.final_amount, a.fee) ELSE 0 END), 0)                             AS completed_revenue
       FROM appointments a
       WHERE 1=1 ${dateFilter}`,
      params,
    );

    const r = rows[0];
    const onlineCount   = Number(r?.online_count   ?? 0);
    const offlineCount  = Number(r?.offline_count  ?? 0);
    const adminCount    = Number(r?.admin_count    ?? 0);
    return successResponse(res, 200, 'Appointment stats fetched successfully', {
      online:    { count: onlineCount,  revenue: Number(r?.online_revenue   ?? 0) },
      offline:   { count: offlineCount, revenue: Number(r?.offline_revenue  ?? 0) },
      admin:     { count: adminCount,   revenue: Number(r?.admin_revenue    ?? 0) },
      completed: { count: Number(r?.completed_count ?? 0), revenue: Number(r?.completed_revenue ?? 0) },
      total:     onlineCount + offlineCount + adminCount,
    });
  } catch (err) {
    console.error('Dashboard appointment stats error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 8. Recent Appointments (dashboard widget) ─────────────────────────────────

// GET /api/v1/admin/dashboard-recent-appointments?limit=5&from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardRecentAppointments = async (req: Request, res: Response) => {
  try {
    const limit  = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 5));
    const from   = req.query.from as string | undefined;
    const to     = req.query.to   as string | undefined;

    const conditions: string[] = [
      "a.payment_status = 'paid'",
    ];
    const params: unknown[] = [];

    if (from) { conditions.push('a.created_at >= ?'); params.push(from + ' 00:00:00'); }
    if (to)   { conditions.push('a.created_at <= ?'); params.push(to   + ' 23:59:59'); }

    const rows = await query<{
      id: number;
      client_name: string;
      client_email: string;
      client_avatar: string | null;
      dietitian_name: string;
      appointment_date: string;
      slot: string;
      amount: number;
      currency: string;
      status: string;
      session_type: string;
      appointment_source: string;
      created_at: string;
    }>(
      `SELECT a.id,
              COALESCE(u.full_name, a.name)  AS client_name,
              COALESCE(u.email, '')           AS client_email,
              u.avatar_url                    AS client_avatar,
              du.full_name                    AS dietitian_name,
              DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS appointment_date,
              a.slot,
              COALESCE(a.final_amount, a.fee) AS amount,
              a.currency,
              a.status,
              a.session_type,
              a.appointment_source,
              DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM appointments a
       LEFT JOIN users u      ON u.id = a.user_id AND u.is_delete = 0
       LEFT JOIN dietitians d ON d.id = a.dietitian_id
       LEFT JOIN users du     ON du.id = d.user_id AND du.is_delete = 0
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.created_at DESC
       LIMIT ${limit}`,
      params,
    );

    return successResponse(res, 200, 'Recent appointments fetched successfully', { appointments: rows });
  } catch (err) {
    console.error('Dashboard recent appointments error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 7. Recent Dietitian Registrations (dashboard widget) ──────────────────────

// GET /api/v1/admin/dashboard-recent-registrations?limit=5&from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardRecentRegistrations = async (req: Request, res: Response) => {
  try {
    const limit  = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 5));
    const from   = req.query.from as string | undefined;
    const to     = req.query.to   as string | undefined;

    const conditions: string[] = ["p.status = 'paid'"];
    const params: unknown[] = [];

    if (from) { conditions.push('p.created_at >= ?'); params.push(from + ' 00:00:00'); }
    if (to)   { conditions.push('p.created_at <= ?'); params.push(to   + ' 23:59:59'); }

    const rows = await query<{
      id: number;
      name: string | null;
      phone: string | null;
      email: string;
      amount: number;
      razorpay_payment_id: string | null;
      payment_verified_at: string | null;
      created_at: string;
    }>(
      `SELECT p.id,
              COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.fullName')), u.full_name)    AS name,
              COALESCE(JSON_UNQUOTE(JSON_EXTRACT(p.registration_data, '$.phone')),    u.phone_number) AS phone,
              p.email, p.amount,
              p.razorpay_payment_id,
              DATE_FORMAT(p.payment_verified_at, '%Y-%m-%d %H:%i:%s') AS payment_verified_at,
              DATE_FORMAT(p.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM dietitian_registration_payments p
       LEFT JOIN dietitians d ON d.id = p.dietitian_id
       LEFT JOIN users u      ON u.id = d.user_id AND u.is_delete = 0
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.created_at DESC
       LIMIT ${limit}`,
      params,
    );

    return successResponse(res, 200, 'Recent registrations fetched successfully', { registrations: rows });
  } catch (err) {
    console.error('Dashboard recent registrations error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/dashboard-recent-gym-registrations?limit=5&from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardRecentGymRegistrations = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 5));
    const from  = req.query.from as string | undefined;
    const to    = req.query.to   as string | undefined;

    const conditions: string[] = ["gp.status = 'paid'"];
    const params: unknown[] = [];

    if (from) { conditions.push('gp.created_at >= ?'); params.push(from + ' 00:00:00'); }
    if (to)   { conditions.push('gp.created_at <= ?'); params.push(to   + ' 23:59:59'); }

    const rows = await query<{
      id: number;
      name: string | null;
      phone: string | null;
      email: string;
      amount: number;
      razorpay_payment_id: string | null;
      payment_verified_at: string | null;
      created_at: string;
    }>(
      `SELECT gp.id,
              COALESCE(go.gym_name, u.full_name) AS name,
              u.phone_number AS phone,
              gp.email, gp.amount,
              gp.razorpay_payment_id,
              DATE_FORMAT(gp.payment_verified_at, '%Y-%m-%d %H:%i:%s') AS payment_verified_at,
              DATE_FORMAT(gp.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM gym_owner_registration_payments gp
       LEFT JOIN gym_owners go ON go.id = gp.gym_owner_id
       LEFT JOIN users u ON u.id = go.user_id AND u.is_delete = 0
       WHERE ${conditions.join(' AND ')}
       ORDER BY gp.created_at DESC
       LIMIT ${limit}`,
      params,
    );

    return successResponse(res, 200, 'Recent gym registrations fetched successfully', { registrations: rows });
  } catch (err) {
    console.error('Dashboard recent gym registrations error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 8b. Dashboard Recent Course Enrollments ───────────────────────────────────

// GET /api/v1/admin/dashboard-recent-course-enrollments?limit=5&from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardRecentCourseEnrollments = async (req: Request, res: Response) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 5));
    const from  = req.query.from as string | undefined;
    const to    = req.query.to   as string | undefined;

    const conditions: string[] = ["ce.payment_status != 'failed'"];
    const params: unknown[] = [];

    if (from) { conditions.push('ce.created_at >= ?'); params.push(from + ' 00:00:00'); }
    if (to)   { conditions.push('ce.created_at <= ?'); params.push(to   + ' 23:59:59'); }

    const rows = await query<{
      id: number;
      name: string | null;
      phone: string | null;
      email: string | null;
      course_title: string | null;
      payment_plan: string;
      amount_paid: number | null;
      course_fee: number;
      payment_status: string;
      created_at: string;
    }>(
      `SELECT ce.id, ce.name, ce.phone, ce.email,
              c.title AS course_title,
              ce.payment_plan, ce.amount_paid, ce.course_fee, ce.payment_status,
              DATE_FORMAT(ce.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM course_enrollments ce
       LEFT JOIN courses c ON ce.course_id = c.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ce.created_at DESC
       LIMIT ${limit}`,
      params,
    );

    return successResponse(res, 200, 'Recent course enrollments fetched successfully', { enrollments: rows });
  } catch (err) {
    console.error('Dashboard recent course enrollments error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 9. Dashboard Export (per-day breakdown by revenue category) ───────────────

// GET /api/v1/admin/dashboard-export?from=YYYY-MM-DD&to=YYYY-MM-DD
export const getDashboardExport = async (req: Request, res: Response) => {
  try {
    const from = (req.query.from as string) || '';
    const to   = (req.query.to   as string) || '';
    if (!from || !to) return errorResponse(res, 400, 'from and to query params are required');

    const range = buildDateRange(from, to);
    if (!range) return errorResponse(res, 400, 'Invalid date range');

    // Query each category's daily revenue in IST
    const [apptRows, dietPlanRows, regRows] = await Promise.all([
      query<{ day: string; revenue: number }>(
        `SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m-%d') AS day,
                COALESCE(SUM(COALESCE(final_amount, fee)), 0) AS revenue
           FROM appointments
          WHERE payment_status = 'paid'
            AND appointment_source = 'platform'
            AND (payment_method = 'razorpay' OR payment_method IS NULL)
            AND created_at BETWEEN ? AND ?
          GROUP BY DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))
          ORDER BY day ASC`,
        [range.current.from, range.current.to],
      ),
      query<{ day: string; revenue: number }>(
        `SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m-%d') AS day,
                COALESCE(SUM(COALESCE(final_amount, amount)), 0) AS revenue
           FROM payments
          WHERE status = 'paid'
            AND diet_form_id IS NOT NULL
            AND created_at BETWEEN ? AND ?
          GROUP BY DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))
          ORDER BY day ASC`,
        [range.current.from, range.current.to],
      ),
      query<{ day: string; revenue: number }>(
        `SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m-%d') AS day,
                COALESCE(SUM(amount), 0) AS revenue
           FROM dietitian_registration_payments
          WHERE status = 'paid'
            AND created_at BETWEEN ? AND ?
          GROUP BY DATE(CONVERT_TZ(created_at, '+00:00', '+05:30'))
          ORDER BY day ASC`,
        [range.current.from, range.current.to],
      ),
    ]);

    // Build lookup maps
    const apptMap  = new Map(apptRows.map(r => [r.day, Number(r.revenue)]));
    const planMap  = new Map(dietPlanRows.map(r => [r.day, Number(r.revenue)]));
    const regMap   = new Map(regRows.map(r => [r.day, Number(r.revenue)]));

    // Enumerate every date in range (IST)
    const rows: { date: string; appointment_consultation: number; diet_plan: number; dietitian_registration: number }[] = [];
    const cursor = new Date(`${from}T00:00:00`);
    const endDate = new Date(`${to}T00:00:00`);
    while (cursor <= endDate) {
      const key = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}-${pad2(cursor.getDate())}`;
      rows.push({
        date: key,
        appointment_consultation: apptMap.get(key) ?? 0,
        diet_plan:                planMap.get(key) ?? 0,
        dietitian_registration:   regMap.get(key)  ?? 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    return successResponse(res, 200, 'Export data fetched successfully', { rows });
  } catch (err) {
    console.error('Dashboard export error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── 8. System Overview ────────────────────────────────────────────────────────

// GET /api/v1/admin/system-overview  (no date filter)
export const getSystemOverview = async (_req: Request, res: Response) => {
  try {
    // DB health check
    let databaseStatus = 'healthy';
    try { await query('SELECT 1'); } catch { databaseStatus = 'unhealthy'; }

    const [activeData, ticketsData] = await Promise.all([
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM users WHERE role = 'user' AND is_active = 1 AND is_delete = 0`),
      query<{ total: number }>(`SELECT COUNT(*) AS total FROM contact_us WHERE is_read = 0`),
    ]);

    // Human-readable server uptime
    const sec  = Math.floor(process.uptime());
    const days = Math.floor(sec / 86400);
    const hrs  = Math.floor((sec % 86400) / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const serverUptime = days > 0 ? `${days}d ${hrs}h` : hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;

    return successResponse(res, 200, 'System overview fetched successfully', {
      serverUptime,
      activeUsers:        Number(activeData[0]?.total   ?? 0),
      databaseStatus,
      openSupportTickets: Number(ticketsData[0]?.total  ?? 0),
    });
  } catch (err) {
    console.error('System overview error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/dietitians/register
export const adminRegisterDietitian = async (req: Request, res: Response) => {
  try {
    const {
      fullName, email, phone, password, state, city, experience,
      registrationNumber, specialization, dateOfBirth, gender, bio,
      languages, services, degrees, awards, availability, documents,
    } = req.body as {
      fullName?: string; email?: string; phone?: string; password?: string;
      state?: string; city?: string; experience?: string;
      registrationNumber?: string;
      specialization?: string[];
      dateOfBirth?: string; gender?: string; bio?: string;
      languages?: string[]; services?: string[];
      degrees?: { degree: string; institute: string; year: string | null }[];
      awards?: { title: string; organization: string; year: string | null }[];
      availability?: Record<string, string[]>;
      documents?: {
        profilePhoto?: string; degreeCertificate?: string;
        registrationCertificate?: string; idProof?: string; experienceCertificate?: string;
      };
    };

    if (!fullName?.trim())    return errorResponse(res, 400, 'fullName is required');
    if (!email?.trim())       return errorResponse(res, 400, 'email is required');
    if (!phone?.trim())       return errorResponse(res, 400, 'phone is required');
    if (!password?.trim())    return errorResponse(res, 400, 'password is required');
    if (password.length < 6)  return errorResponse(res, 400, 'password must be at least 6 characters');
    if (!state?.trim())       return errorResponse(res, 400, 'state is required');
    if (!city?.trim())        return errorResponse(res, 400, 'city is required');
    if (!experience?.trim())  return errorResponse(res, 400, 'experience is required');

    const normalizedPhone = phone.replace(/\D/g, '').replace(/^91/, '').slice(-10);
    if (normalizedPhone.length !== 10) return errorResponse(res, 400, 'Enter a valid 10-digit Indian mobile number');

    const existingEmail = await findUserByEmail(email.trim());
    if (existingEmail) return errorResponse(res, 409, 'Email is already registered');

    const existingPhone = await findUserByPhoneNumber(normalizedPhone);
    if (existingPhone) return errorResponse(res, 409, 'Phone number is already registered');

    const regNumber = (!registrationNumber || registrationNumber.trim().toUpperCase() === 'N/A')
      ? null
      : registrationNumber.trim();

    if (regNumber) {
      const existingReg = await findDietitianByRegistrationNumber(regNumber);
      if (existingReg) return errorResponse(res, 409, 'Registration number is already used');
    }

    const nullIfEmpty = (val: string | null | undefined): string | null =>
      val && val.trim() !== '' ? val.trim() : null;

    const user = await createUser({
      full_name:    fullName.trim(),
      email:        email.trim().toLowerCase(),
      password:     password,
      phone_code:   '+91',
      phone_number: normalizedPhone,
      role:         'dietitian',
    });
    if (!user) return errorResponse(res, 500, 'Failed to create user account');

    const cleanedDegrees = degrees
      ?.map((d) => ({ ...d, institute: nullIfEmpty(d.institute) ?? '', year: nullIfEmpty(d.year) }))
      ?? null;

    const cleanedAwards = awards
      ?.map((a) => ({ ...a, organization: nullIfEmpty(a.organization) ?? '', year: nullIfEmpty(a.year) }))
      ?? null;

    const dietitian = await createDietitian({
      user_id:                  user.id,
      state:                    state.trim(),
      city:                     city.trim(),
      registration_number:      regNumber,
      experience:               experience.trim(),
      specialization:           specialization ?? [],
      date_of_birth:            nullIfEmpty(dateOfBirth),
      gender:                   nullIfEmpty(gender),
      bio:                      nullIfEmpty(bio),
      languages:                languages ?? null,
      services:                 services ?? null,
      degrees:                  cleanedDegrees,
      awards:                   cleanedAwards,
      availability:             availability ?? null,
      profile_photo:            nullIfEmpty(documents?.profilePhoto),
      degree_certificate:       nullIfEmpty(documents?.degreeCertificate),
      registration_certificate: nullIfEmpty(documents?.registrationCertificate),
      id_proof:                 nullIfEmpty(documents?.idProof),
      experience_certificate:   nullIfEmpty(documents?.experienceCertificate),
    });
    if (!dietitian) return errorResponse(res, 500, 'Failed to create dietitian profile');

    if (user.email) {
      const { subject, html, text } = dietitianWelcomeEmail(user.full_name ?? fullName);
      void sendEmail({ to: user.email, subject, html, text }).catch((err) => {
        console.error('Admin register dietitian welcome email failed:', err);
      });
    }

    return successResponse(res, 201, 'Dietitian registered successfully', {
      user: {
        id:           user.id,
        full_name:    user.full_name,
        email:        user.email,
        phone_number: user.phone_number,
        role:         user.role,
      },
      dietitian: {
        id:                  dietitian.id,
        state:               dietitian.state,
        city:                dietitian.city,
        registration_number: dietitian.registration_number,
        experience:          dietitian.experience,
        specialization:      dietitian.specialization,
        degrees:             dietitian.degrees,
        is_verified:         dietitian.is_verified,
        documents: {
          profile_photo:            dietitian.profile_photo,
          degree_certificate:       dietitian.degree_certificate,
          registration_certificate: dietitian.registration_certificate,
          id_proof:                 dietitian.id_proof,
          experience_certificate:   dietitian.experience_certificate,
        },
      },
    });
  } catch (err) {
    console.error('adminRegisterDietitian error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
