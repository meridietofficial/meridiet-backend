import type { Request, Response } from 'express';
import {
  getGymOwnersPaginated,
  findGymOwnerById,
  verifyGymOwner,
  adminCreditGymOwnerPlanCredits,
} from '../models/GymOwner';
import { findUserById, updateUser } from '../models/User';
import { execute } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';

// ── GET /admin/gym-owners ─────────────────────────────────────────────────────
// Query: ?page=1&limit=20&search=&is_verified=0|1&status=active|blocked
export const adminListGymOwners = async (req: Request, res: Response) => {
  try {
    const page  = Math.max(1, Number(req.query.page)  || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const is_verified =
      req.query.is_verified === '1' ? 1 :
      req.query.is_verified === '0' ? 0 :
      undefined;

    const { rows, total } = await getGymOwnersPaginated({
      page,
      limit,
      search:             req.query.search              as string | undefined,
      is_verified,
      status:             req.query.status              as string | undefined,
      subscriptionStatus: req.query.subscription_status as string | undefined,
      sortBy:             req.query.sortBy              as string | undefined,
      sortOrder:          req.query.sortOrder           as string | undefined,
      startDate:          req.query.startDate           as string | undefined,
      endDate:            req.query.endDate             as string | undefined,
    });

    return successResponse(res, 200, 'Gym owners fetched', {
      gym_owners: rows,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('Admin list gym owners error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── GET /admin/gym-owners/:id ─────────────────────────────────────────────────
export const adminGetGymOwner = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return errorResponse(res, 400, 'Invalid gym owner id');

    const gymOwner = await findGymOwnerById(id);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner not found');

    return successResponse(res, 200, 'Gym owner fetched', { gym_owner: gymOwner });
  } catch (err) {
    console.error('Admin get gym owner error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── POST /admin/gym-owners/:id/verify ────────────────────────────────────────
export const adminVerifyGymOwner = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return errorResponse(res, 400, 'Invalid gym owner id');

    const gymOwner = await findGymOwnerById(id);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner not found');

    if (gymOwner.is_verified) {
      return errorResponse(res, 409, 'Gym owner is already verified');
    }

    await verifyGymOwner(id);
    return successResponse(res, 200, 'Gym owner verified successfully');
  } catch (err) {
    console.error('Admin verify gym owner error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── POST /admin/gym-owners/:id/recharge ──────────────────────────────────────
// Body: { amount: number }
export const adminRechargeGymOwner = async (req: Request, res: Response) => {
  try {
    const id     = Number(req.params.id);
    const amount = Number(req.body.amount);

    if (isNaN(id))     return errorResponse(res, 400, 'Invalid gym owner id');
    if (!amount || amount <= 0) return errorResponse(res, 400, 'amount must be a positive number');

    const gymOwner = await findGymOwnerById(id);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner not found');

    const result = await adminCreditGymOwnerPlanCredits(id, amount);
    if (!result.credited) {
      return errorResponse(res, 404, 'Gym owner not found');
    }

    return successResponse(res, 200, `₹${amount} plan credits added successfully`, {
      gym_owner_id:  id,
      amount_added:  amount,
      new_balance:   result.new_balance,
    });
  } catch (err) {
    console.error('Admin recharge gym owner error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── PATCH /admin/gym-owners/:id/toggle-active ─────────────────────────────────
// Toggles the user's is_active flag (block / unblock the gym owner).
export const adminToggleGymOwnerActive = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return errorResponse(res, 400, 'Invalid gym owner id');

    const gymOwner = await findGymOwnerById(id);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner not found');

    const user = await findUserById(gymOwner.user_id);
    if (!user) return errorResponse(res, 404, 'User not found');

    const newActive = !user.is_active;
    await updateUser(gymOwner.user_id, { is_active: newActive });

    return successResponse(res, 200, newActive ? 'Gym owner unblocked' : 'Gym owner blocked', {
      gym_owner_id: id,
      is_active:    newActive,
    });
  } catch (err) {
    console.error('Admin toggle gym owner active error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── DELETE /admin/gym-owners/:id ─────────────────────────────────────────────
// Soft-deletes the gym owner's user account.
export const adminDeleteGymOwner = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return errorResponse(res, 400, 'Invalid gym owner id');

    const gymOwner = await findGymOwnerById(id);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner not found');

    await execute(
      'UPDATE users SET is_delete = 1, is_active = 0 WHERE id = ?',
      [gymOwner.user_id],
    );

    return successResponse(res, 200, 'Gym owner deleted successfully');
  } catch (err) {
    console.error('Admin delete gym owner error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
