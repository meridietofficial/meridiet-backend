import type { Request, Response } from 'express';
import { findGymOwnerByUserId, findGymOwnerById, updateGymOwner } from '../models/GymOwner';
import { successResponse, errorResponse } from '../utils/response';
import { uploadBufferToS3 } from '../services/uploadToS3';

const getGymOwnerOrFail = async (userId: number, res: Response) => {
  const g = await findGymOwnerByUserId(userId);
  if (!g) { errorResponse(res, 404, 'Gym owner profile not found'); return null; }
  return g;
};

// ── GET /api/v1/gym-owner/profile ─────────────────────────────────────────────
export const getGymOwnerProfile = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const full = await findGymOwnerById(gymOwner.id);
    if (!full) return errorResponse(res, 404, 'Gym owner profile not found');

    return successResponse(res, 200, 'Profile fetched', {
      id:                   full.id,
      user_id:              full.user_id,
      full_name:            full.full_name,
      email:                full.email,
      phone_code:           full.phone_code,
      phone_number:         full.phone_number,
      avatar_url:           full.avatar_url,
      is_active:            full.is_active,
      gym_name:             full.gym_name,
      city:                 full.city,
      state:                full.state,
      address:              full.address,
      pincode:              full.pincode,
      logo_url:             full.logo_url ?? null,
      is_verified:          full.is_verified,
      subscription_status:  full.subscription_status,
      subscription_ends_at: full.subscription_ends_at,
      plan_credits:         Number(full.plan_credits),
      created_at:           full.created_at,
      updated_at:           full.updated_at,
    });
  } catch (err) {
    console.error('Get gym owner profile error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── PUT /api/v1/gym-owner/profile ─────────────────────────────────────────────
export const updateGymOwnerProfile = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const { gym_name, city, state, address, pincode } = req.body as Record<string, unknown>;

    if (gym_name !== undefined && String(gym_name).trim() === '') {
      return errorResponse(res, 400, 'gym_name cannot be empty');
    }

    const updated = await updateGymOwner(gymOwner.id, {
      ...(gym_name  !== undefined && { gym_name:  String(gym_name).trim() }),
      ...(city      !== undefined && { city:      city      ? String(city).trim()      : null }),
      ...(state     !== undefined && { state:     state     ? String(state).trim()     : null }),
      ...(address   !== undefined && { address:   address   ? String(address).trim()   : null }),
      ...(pincode   !== undefined && { pincode:   pincode   ? String(pincode).trim()   : null }),
    });

    if (!updated) return errorResponse(res, 500, 'Failed to update profile');

    return successResponse(res, 200, 'Profile updated successfully', {
      id:       updated.id,
      gym_name: updated.gym_name,
      city:     updated.city,
      state:    updated.state,
      address:  updated.address,
      pincode:  updated.pincode,
      logo_url: updated.logo_url ?? null,
    });
  } catch (err) {
    console.error('Update gym owner profile error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── POST /api/v1/gym-owner/logo ───────────────────────────────────────────────
// Accepts multipart/form-data with field "logo" (image file, max 2 MB).
export const uploadGymOwnerLogo = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const file = req.file;
    if (!file) return errorResponse(res, 400, 'No file uploaded');

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.mimetype)) {
      return errorResponse(res, 400, 'Only JPEG, PNG, WebP, or SVG images are allowed');
    }

    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? 'jpg';
    const s3Key = `gym-owner-logos/gym_${gymOwner.id}_${Date.now()}.${ext}`;
    const logoUrl = await uploadBufferToS3(file.buffer, s3Key, file.mimetype);

    await updateGymOwner(gymOwner.id, { logo_url: logoUrl });

    return successResponse(res, 200, 'Logo uploaded successfully', { logo_url: logoUrl });
  } catch (err) {
    console.error('Upload gym owner logo error:', err);
    return errorResponse(res, 500, 'Failed to upload logo');
  }
};
