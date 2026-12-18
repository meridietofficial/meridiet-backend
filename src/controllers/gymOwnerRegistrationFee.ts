import crypto from 'crypto';
import type { Request, Response } from 'express';
import { razorpay } from '../config/razorpay';
import { env } from '../config/env';
import { findGymOwnerByUserId, activateGymOwnerSubscription, renewGymOwnerSubscription } from '../models/GymOwner';
import { findUserById } from '../models/User';
import {
  createGymOwnerRegistrationPayment,
  findGymOwnerRegistrationPaymentByOrderId,
  markGymOwnerRegistrationPaid,
  markGymOwnerRegistrationFailed,
} from '../models/GymOwnerRegistrationPayment';
import { getGymOwnerRegistrationFee } from '../models/Setting';
import { successResponse, errorResponse } from '../utils/response';

// POST /api/v1/gym-owner/registration-fee/create-order
export const createGymOwnerRegistrationFeeOrder = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);

    const gymOwner = await findGymOwnerByUserId(userId);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner profile not found');

    if (gymOwner.subscription_status === 'active') {
      return successResponse(res, 200, 'Subscription already active', { already_active: true });
    }

    const user = await findUserById(userId);
    if (!user) return errorResponse(res, 404, 'User not found');

    const fee = await getGymOwnerRegistrationFee();

    const order = await razorpay.orders.create({
      amount:   fee * 100,
      currency: 'INR',
      receipt:  `gor_${gymOwner.id}_${Date.now()}`,
    });

    await createGymOwnerRegistrationPayment({
      gym_owner_id:      gymOwner.id,
      email:             user.email ?? '',
      amount:            fee,
      razorpay_order_id: order.id,
    });

    return successResponse(res, 201, 'Order created', {
      order_id: order.id,
      amount:   fee,
      currency: 'INR',
      key_id:   env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error('Gym owner registration fee create-order error:', err);
    return errorResponse(res, 500, 'Failed to create payment order');
  }
};

// POST /api/v1/gym-owner/registration-fee/verify-payment
export const verifyGymOwnerRegistrationFeePayment = async (req: Request, res: Response) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return errorResponse(res, 400, 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required');
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    await markGymOwnerRegistrationFailed(razorpay_order_id).catch(() => null);
    return errorResponse(res, 400, 'Payment verification failed: invalid signature');
  }

  try {
    const record = await findGymOwnerRegistrationPaymentByOrderId(razorpay_order_id);
    if (!record) return errorResponse(res, 404, 'Order not found');

    if (record.status === 'paid') {
      return successResponse(res, 200, 'Payment already confirmed', {
        gym_owner_id:        record.gym_owner_id,
        subscription_status: 'active',
      });
    }

    const { success, gym_owner_id } = await markGymOwnerRegistrationPaid(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );

    if (!success || !gym_owner_id) {
      return successResponse(res, 200, 'Payment already confirmed', {
        gym_owner_id:        record.gym_owner_id,
        subscription_status: 'active',
      });
    }

    // First-time activation sets is_verified = 1; renewal just extends dates
    const gymOwner = await findGymOwnerByUserId(Number(req.user?.sub));
    if (gymOwner?.subscription_status === 'expired') {
      await renewGymOwnerSubscription(gym_owner_id);
    } else {
      await activateGymOwnerSubscription(gym_owner_id);
    }

    return successResponse(res, 200, 'Payment verified. Gym dashboard activated.', {
      gym_owner_id:        gym_owner_id,
      subscription_status: 'active',
    });
  } catch (err) {
    console.error('Gym owner registration fee verify-payment error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/gym-owner/registration-fee/failed
export const markGymOwnerRegistrationFeePaymentFailed = async (req: Request, res: Response) => {
  try {
    const { razorpay_order_id } = req.body as { razorpay_order_id?: string };
    if (!razorpay_order_id) return errorResponse(res, 400, 'razorpay_order_id is required');
    await markGymOwnerRegistrationFailed(razorpay_order_id);
    return successResponse(res, 200, 'Marked as failed');
  } catch (err) {
    console.error('Gym owner registration fee mark-failed error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
