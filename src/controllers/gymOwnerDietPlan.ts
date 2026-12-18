import type { Request, Response } from 'express';
import { findGymOwnerByUserId } from '../models/GymOwner';
import { debitGymOwnerForDietPlan, PLAN_COST_1_WEEK, PLAN_COST_1_MONTH } from '../models/GymOwner';
import { createDietForm, updateDietForm, findDietFormById } from '../models/DietForm';
import {
  findDietPlanById,
  findDietPlanWithFormById,
  findDietPlansByGymOwnerId,
  createGymOwnerDraftDietPlan,
  updateDraftPlanData,
} from '../models/DietPlan';
import type { WeekPlan, FeaturedRecipe } from '../models/DietPlan';
import { generateAndDeliverDietPlan } from '../services/dietPlanDelivery';
import { successResponse, errorResponse } from '../utils/response';

// ── helpers ────────────────────────────────────────────────────────────────────

const getGymOwnerOrFail = async (userId: number, res: Response) => {
  const g = await findGymOwnerByUserId(userId);
  if (!g) { errorResponse(res, 404, 'Gym owner profile not found'); return null; }
  if (!g.is_verified || g.subscription_status !== 'active') {
    errorResponse(res, 403, 'Your gym subscription is not active. Please complete payment to access this feature.');
    return null;
  }
  return g;
};

const getOwnedPlanOrFail = async (planId: number, gymOwnerId: number, res: Response) => {
  const plan = await findDietPlanById(planId);
  if (!plan) { errorResponse(res, 404, 'Diet plan not found'); return null; }
  if (plan.gym_owner_id !== gymOwnerId) { errorResponse(res, 403, 'Access denied'); return null; }
  return plan;
};

// ── POST /api/v1/gym-owner/diet-plans ─────────────────────────────────────────
// Creates a manual draft diet plan for a gym client.
// Body: full_name (required), email?, whatsapp?, plan_type (1=week, 2=month),
//       + all standard health form fields (age, gender, height, weight, goals, etc.)
export const createGymOwnerDietPlan = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const { full_name, email, whatsapp, ...formFields } = req.body as Record<string, unknown>;

    if (!full_name || String(full_name).trim() === '') {
      return errorResponse(res, 400, 'full_name is required');
    }

    const form = await createDietForm({
      user_id:      null,
      full_name:    String(full_name).trim(),
      email:        email   ? String(email).trim()   : null,
      whatsapp:     whatsapp ? String(whatsapp).trim() : null,
      contact_name: String(full_name).trim(),
      plan_type:    2,
      ...formFields,
    });
    if (!form) return errorResponse(res, 500, 'Failed to create diet form');

    const plan = await createGymOwnerDraftDietPlan(form.id, gymOwner.id);
    if (!plan) return errorResponse(res, 500, 'Failed to create draft plan');

    const resolvedPlanType = Number(formFields.plan_type) === 1 ? 1 : 2;
    const planCost = resolvedPlanType === 1 ? PLAN_COST_1_WEEK : PLAN_COST_1_MONTH;

    return successResponse(res, 201, 'Draft created successfully', {
      plan_id:  plan.id,
      form_id:  form.id,
      status:   plan.status,
      cost:     planCost,
      note:     `₹${planCost} will be deducted from your plan credits when you generate the plan`,
    });
  } catch (err) {
    console.error('Create gym owner diet plan error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── PUT /api/v1/gym-owner/diet-plans/:id ──────────────────────────────────────
// Update the diet form fields of a draft before generating.
export const updateGymOwnerDietPlan = async (req: Request, res: Response) => {
  try {
    const userId  = Number(req.user?.sub);
    const planId  = Number(req.params.id);
    if (isNaN(planId)) return errorResponse(res, 400, 'Invalid plan id');

    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const plan = await getOwnedPlanOrFail(planId, gymOwner.id, res);
    if (!plan) return;
    if (plan.status !== 'draft') return errorResponse(res, 400, 'Only draft plans can be edited');

    await updateDietForm(plan.form_id, req.body as Record<string, unknown>);
    return successResponse(res, 200, 'Draft updated successfully');
  } catch (err) {
    console.error('Update gym owner diet plan error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── POST /api/v1/gym-owner/diet-plans/:id/generate ───────────────────────────
// Deducts plan credits and triggers AI generation.
// Returns 202 — poll GET /diet-plans/:id until status = completed | failed.
export const generateGymOwnerDietPlan = async (req: Request, res: Response) => {
  try {
    const userId  = Number(req.user?.sub);
    const planId  = Number(req.params.id);
    if (isNaN(planId)) return errorResponse(res, 400, 'Invalid plan id');

    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const plan = await getOwnedPlanOrFail(planId, gymOwner.id, res);
    if (!plan) return;

    if (plan.status === 'generating') {
      return successResponse(res, 202, 'Generation already in progress');
    }
    if (plan.status === 'completed' || plan.status === 'sent') {
      return errorResponse(res, 409, 'Plan is already generated');
    }
    if (plan.status === 'archived') {
      return errorResponse(res, 400, 'Cannot generate an archived plan');
    }
    if (plan.status !== 'draft') {
      return errorResponse(res, 400, 'Plan must be in draft status to generate');
    }

    const form = await findDietFormById(plan.form_id);
    if (!form) return errorResponse(res, 404, 'Diet form associated with this plan not found');
    if (form.plan_type !== 1 && form.plan_type !== 2) {
      return errorResponse(res, 400, 'Plan type is not set. Please update the diet form with a valid plan type (1 = 1 week, 2 = 1 month) before generating.');
    }

    const planCost = form.plan_type === 1 ? PLAN_COST_1_WEEK : PLAN_COST_1_MONTH;

    if (Number(gymOwner.plan_credits) < planCost) {
      return errorResponse(res, 402, `Insufficient plan credits. You need at least ₹${planCost} to generate this plan. Current balance: ₹${gymOwner.plan_credits}`);
    }

    const debit = await debitGymOwnerForDietPlan(gymOwner.id, planCost);
    if (!debit.debited) {
      if (debit.reason === 'insufficient_balance') {
        return errorResponse(res, 402, `Insufficient plan credits. You need at least ₹${planCost} to generate this plan.`);
      }
      return errorResponse(res, 500, 'Failed to process credit deduction');
    }

    // Run AI pipeline in background — gym owner previews via dashboard (no PDF/S3)
    void generateAndDeliverDietPlan(
      plan.form_id,
      null,
      undefined,
      null,
      null,
      plan.id,
      true,
    ).catch((err) => console.error('[gym owner generate] pipeline error:', err));

    return successResponse(res, 202, 'Generation started. Poll GET /diet-plans/:id until status changes to completed or failed.', {
      deducted_amount:  planCost,
      credits_remaining: debit.new_balance,
    });
  } catch (err) {
    console.error('Generate gym owner diet plan error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── PUT /api/v1/gym-owner/diet-plans/:id/content ─────────────────────────────
// Edit the AI-generated plan content after generation, before downloading.
// Allowed on status: completed or sent.
export const editGymOwnerDietPlanContent = async (req: Request, res: Response) => {
  try {
    const userId  = Number(req.user?.sub);
    const planId  = Number(req.params.id);
    if (isNaN(planId)) return errorResponse(res, 400, 'Invalid plan id');

    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const plan = await getOwnedPlanOrFail(planId, gymOwner.id, res);
    if (!plan) return;

    if (plan.status !== 'completed' && plan.status !== 'sent') {
      return errorResponse(res, 400, `Plan can only be edited when status is completed or sent. Current status: "${plan.status}"`);
    }

    const {
      client_name, calorie_range, protein_target_g, carbs_target_g, fat_target_g,
      primary_goal, plan_duration, diet_type, hydration_guide,
      weeks, general_tips, featured_recipes, notes,
    } = req.body as Record<string, unknown>;

    await updateDraftPlanData(planId, {
      ...(client_name      !== undefined && { client_name:      String(client_name) }),
      ...(calorie_range    !== undefined && { calorie_range:    String(calorie_range) }),
      ...(protein_target_g !== undefined && { protein_target_g: Number(protein_target_g) }),
      ...(carbs_target_g   !== undefined && { carbs_target_g:   Number(carbs_target_g) }),
      ...(fat_target_g     !== undefined && { fat_target_g:     Number(fat_target_g) }),
      ...(primary_goal     !== undefined && { primary_goal:     String(primary_goal) }),
      ...(plan_duration    !== undefined && { plan_duration:    String(plan_duration) }),
      ...(diet_type        !== undefined && { diet_type:        String(diet_type) }),
      ...(hydration_guide  !== undefined && { hydration_guide:  String(hydration_guide) }),
      ...(weeks            !== undefined && { weeks:            weeks as WeekPlan[] }),
      ...(general_tips     !== undefined && { general_tips:     general_tips as string[] }),
      ...(featured_recipes !== undefined && { featured_recipes: featured_recipes as FeaturedRecipe[] }),
      ...(notes            !== undefined && { notes:            String(notes) }),
    });

    return successResponse(res, 200, 'Plan content updated successfully');
  } catch (err) {
    console.error('Edit gym owner diet plan content error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── GET /api/v1/gym-owner/diet-plans ─────────────────────────────────────────
// Query: ?status=draft|completed|generating|failed|archived|sent&page=1&limit=10
export const listGymOwnerDietPlans = async (req: Request, res: Response) => {
  try {
    const userId = Number(req.user?.sub);
    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const page   = Math.max(1, Number(req.query.page)  || 1);
    const limit  = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const status = req.query.status as string | undefined;

    const VALID = ['generating', 'completed', 'failed', 'draft', 'archived', 'sent'];
    if (status && !VALID.includes(status)) {
      return errorResponse(res, 400, `status must be one of: ${VALID.join(', ')}`);
    }

    const { plans, total } = await findDietPlansByGymOwnerId(gymOwner.id, status, page, limit);
    return successResponse(res, 200, 'Diet plans fetched', {
      plans,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('List gym owner diet plans error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── GET /api/v1/gym-owner/diet-plans/:id ─────────────────────────────────────
// Returns full plan + diet form for preview or PDF download.
export const getGymOwnerDietPlan = async (req: Request, res: Response) => {
  try {
    const userId  = Number(req.user?.sub);
    const planId  = Number(req.params.id);
    if (isNaN(planId)) return errorResponse(res, 400, 'Invalid plan id');

    const gymOwner = await getGymOwnerOrFail(userId, res);
    if (!gymOwner) return;

    const plan = await findDietPlanWithFormById(planId);
    if (!plan) return errorResponse(res, 404, 'Diet plan not found');
    if (plan.gym_owner_id !== gymOwner.id) return errorResponse(res, 403, 'Access denied');

    return successResponse(res, 200, 'Diet plan fetched', { plan });
  } catch (err) {
    console.error('Get gym owner diet plan error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
