import crypto from 'crypto';
import type { Request, Response } from 'express';
import { razorpay } from '../config/razorpay';
import { env } from '../config/env';
import { findGymOwnerByUserId, creditGymOwnerPlanCredits } from '../models/GymOwner';
import {
  createCreditsPurchaseOrder,
  findCreditsPurchaseByOrderId,
  markCreditsPurchasePaid,
  markCreditsPurchaseFailed,
} from '../models/GymOwnerCreditsPurchase';
import { listCreditsTransactions } from '../models/GymOwnerCreditsTransaction';
import { successResponse, errorResponse } from '../utils/response';

const MIN_RECHARGE = 100;
const MAX_RECHARGE = 50000;

// POST /api/v1/gym-owner/credits/recharge/create-order
// Body: { amount }  (in ₹, integer)
export const createGymOwnerCreditsRechargeOrder = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const { amount } = req.body as { amount?: number };

    if (!amount || !Number.isInteger(Number(amount))) {
      return errorResponse(res, 400, 'amount is required and must be a whole number');
    }

    const amt = Number(amount);
    if (amt < MIN_RECHARGE) return errorResponse(res, 400, `Minimum recharge amount is ₹${MIN_RECHARGE}`);
    if (amt > MAX_RECHARGE) return errorResponse(res, 400, `Maximum recharge amount is ₹${MAX_RECHARGE}`);

    const gymOwner = await findGymOwnerByUserId(userId);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner profile not found');

    const order = await razorpay.orders.create({
      amount: amt * 100,
      currency: 'INR',
      receipt: `go_credits_${gymOwner.id}_${Date.now()}`,
    });

    await createCreditsPurchaseOrder(gymOwner.id, amt, order.id);

    return successResponse(res, 201, 'Recharge order created', {
      order_id: order.id,
      amount:   amt,
      currency: 'INR',
      key_id:   env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error('Gym owner credits recharge create-order error:', err);
    return errorResponse(res, 500, 'Failed to create recharge order');
  }
};

// POST /api/v1/gym-owner/credits/recharge/verify-payment
// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
export const verifyGymOwnerCreditsRechargePayment = async (req: Request, res: Response) => {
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
    await markCreditsPurchaseFailed(razorpay_order_id).catch(() => null);
    return errorResponse(res, 400, 'Payment verification failed: invalid signature');
  }

  try {
    const purchase = await findCreditsPurchaseByOrderId(razorpay_order_id);
    if (!purchase) return errorResponse(res, 404, 'Recharge order not found');
    if (purchase.status === 'paid')   return errorResponse(res, 409, 'Payment already verified');
    if (purchase.status === 'failed') return errorResponse(res, 409, 'This order was marked as failed');

    await markCreditsPurchasePaid(razorpay_order_id, razorpay_payment_id, razorpay_signature);

    const result = await creditGymOwnerPlanCredits(
      purchase.gym_owner_id,
      purchase.credits_added,
      'recharge',
      `Recharge — ₹${purchase.credits_added} plan credits added`,
      `purchase_${purchase.id}`,
    );
    if (!result.credited) {
      return errorResponse(res, 404, 'Gym owner profile not found');
    }

    return successResponse(res, 200, 'Plan credits recharged successfully', {
      amount_added:  purchase.credits_added,
      plan_credits:  result.new_balance,
    });
  } catch (err) {
    console.error('Gym owner credits recharge verify-payment error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/gym-owner/credits/recharge/failed
// Body: { razorpay_order_id }
export const markGymOwnerCreditsRechargeFailed = async (req: Request, res: Response) => {
  try {
    const { razorpay_order_id } = req.body as { razorpay_order_id?: string };
    if (!razorpay_order_id) return errorResponse(res, 400, 'razorpay_order_id is required');
    await markCreditsPurchaseFailed(razorpay_order_id);
    return successResponse(res, 200, 'Recharge marked as failed');
  } catch (err) {
    console.error('Gym owner credits recharge mark-failed error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/gym-owner/credits/transactions?page=1&limit=20
export const listGymOwnerCreditsTransactions = async (req: Request, res: Response) => {
  try {
    const userId  = Number(req.user?.sub);
    const gymOwner = await (await import('../models/GymOwner')).findGymOwnerByUserId(userId);
    if (!gymOwner) return errorResponse(res, 404, 'Gym owner profile not found');

    const page  = Math.max(1, Number(req.query.page)  || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const { rows, total } = await listCreditsTransactions(gymOwner.id, page, limit);
    return successResponse(res, 200, 'Transactions fetched', {
      transactions: rows,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('List gym owner credits transactions error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
