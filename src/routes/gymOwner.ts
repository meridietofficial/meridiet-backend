import { Router } from 'express';
import multer from 'multer';
import { getGymOwnerProfile, updateGymOwnerProfile, uploadGymOwnerLogo } from '../controllers/gymOwner';
const logoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
import {
  createGymOwnerDietPlan,
  updateGymOwnerDietPlan,
  generateGymOwnerDietPlan,
  editGymOwnerDietPlanContent,
  listGymOwnerDietPlans,
  getGymOwnerDietPlan,
} from '../controllers/gymOwnerDietPlan';
import {
  createGymOwnerRegistrationFeeOrder,
  verifyGymOwnerRegistrationFeePayment,
  markGymOwnerRegistrationFeePaymentFailed,
} from '../controllers/gymOwnerRegistrationFee';
import {
  createGymOwnerCreditsRechargeOrder,
  verifyGymOwnerCreditsRechargePayment,
  markGymOwnerCreditsRechargeFailed,
  listGymOwnerCreditsTransactions,
} from '../controllers/gymOwnerCreditsRecharge';
import { authenticate, authorize } from '../middlewares/authenticate';

export const gymOwnerRouter = Router();

// ── Registration fee (accessible to any authenticated gym_owner, even unverified) ──
gymOwnerRouter.post('/registration-fee/create-order',   authenticate, authorize('gym_owner'), createGymOwnerRegistrationFeeOrder);
gymOwnerRouter.post('/registration-fee/verify-payment', authenticate, authorize('gym_owner'), verifyGymOwnerRegistrationFeePayment);
gymOwnerRouter.post('/registration-fee/failed',         authenticate, authorize('gym_owner'), markGymOwnerRegistrationFeePaymentFailed);

// ── Profile ───────────────────────────────────────────────────────────────────
gymOwnerRouter.get('/profile',  authenticate, authorize('gym_owner'), getGymOwnerProfile);
gymOwnerRouter.put('/profile',  authenticate, authorize('gym_owner'), updateGymOwnerProfile);
gymOwnerRouter.post('/logo',    authenticate, authorize('gym_owner'), logoUpload.single('logo'), uploadGymOwnerLogo);

// ── Credits Recharge ─────────────────────────────────────────────────────────
gymOwnerRouter.post('/credits/recharge/create-order',   authenticate, authorize('gym_owner'), createGymOwnerCreditsRechargeOrder);
gymOwnerRouter.post('/credits/recharge/verify-payment', authenticate, authorize('gym_owner'), verifyGymOwnerCreditsRechargePayment);
gymOwnerRouter.post('/credits/recharge/failed',         authenticate, authorize('gym_owner'), markGymOwnerCreditsRechargeFailed);
gymOwnerRouter.get('/credits/transactions',             authenticate, authorize('gym_owner'), listGymOwnerCreditsTransactions);

// ── Diet Plans ────────────────────────────────────────────────────────────────
gymOwnerRouter.post('/diet-plans',                  authenticate, authorize('gym_owner'), createGymOwnerDietPlan);
gymOwnerRouter.get('/diet-plans',                   authenticate, authorize('gym_owner'), listGymOwnerDietPlans);
gymOwnerRouter.get('/diet-plans/:id',               authenticate, authorize('gym_owner'), getGymOwnerDietPlan);
gymOwnerRouter.put('/diet-plans/:id',               authenticate, authorize('gym_owner'), updateGymOwnerDietPlan);
gymOwnerRouter.post('/diet-plans/:id/generate',     authenticate, authorize('gym_owner'), generateGymOwnerDietPlan);
gymOwnerRouter.put('/diet-plans/:id/content',       authenticate, authorize('gym_owner'), editGymOwnerDietPlanContent);
