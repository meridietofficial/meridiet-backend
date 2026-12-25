import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/authenticate';
import { adminLogin, refreshAdminToken, getAdminProfile, changeAdminPassword, getDietitianList, getDietitianRequests, getDietitianDetails, toggleBlockDietitian, deleteDietitian, verifyDietitianHandler, getUserList, getUserDetails, toggleBlockUser, deleteUser, getDashboardStats, getDashboardRevenue, getDashboardUserGrowth, getDashboardConsultations, getDashboardAppointmentStats, getDashboardRecentAppointments, getDashboardRecentRegistrations, getDashboardRecentGymRegistrations, getDashboardRecentCourseEnrollments, getSystemOverview, adminRegisterDietitian, getDashboardExport } from '../controllers/admin';
import { listDietPlansForAdmin, getDietPlanForAdmin, editDietPlan, sendDietPlanToUser, retryDietPlanGeneration, listManualDietPlansForAdmin, getManualDietPlanForAdmin, getDietFormRequests, getPaidDietCharts, getDietChartDetails, previewDietPlan } from '../controllers/adminDietPlan';
import { adminCreateCoupon, adminListCoupons, adminGetCoupon, adminUpdateCoupon, adminDeactivateCoupon, adminGetCouponUsages, adminGetAllCouponUsages } from '../controllers/coupon';
import { adminListEnquiries, adminGetEnquiry, adminUpdateEnquiryStatus, adminListEnrollments, adminGetEnrollment, adminCourseStats } from '../controllers/adminCourse';
import { adminListCourses, adminGetCourse, adminCreateCourse, adminUpdateCourse, adminDeleteCourse, adminToggleCourse } from '../controllers/adminCourses';
import { adminListLectures, adminCreateLecture, adminUpdateLecture, adminDeleteLecture, adminToggleLecture, adminCreateLectureInSection, adminUpdateLectureInSection, adminDeleteLectureInSection, adminToggleLectureInSection } from '../controllers/adminCourseLectures';
import { adminGetCourseContent, adminListSections, adminCreateSection, adminUpdateSection, adminDeleteSection, adminToggleSection } from '../controllers/adminCourseSections';
import multer, { MulterError } from 'multer';
import type { Request, Response, NextFunction } from 'express';
const lectureUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
// Return proper JSON for multer errors (e.g. LIMIT_FILE_SIZE) instead of crashing
function handleMulterError(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if (err instanceof MulterError) {
    return res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'File must be under 20 MB.' : err.message });
  }
  return next(err);
}
import {
  adminGetAppointments,
  adminGetOnlineAppointments,
  adminGetOfflineAppointments,
  adminGetAppointmentById,
  adminApprovePayment,
  adminGetPendingApprovalsList,
  adminGetPaymentHistoryList,
  adminGetNoShowQueueHandler,
  adminGetPendingNoShowApprovalsHandler,
  adminMarkNoShow,
  adminApproveNoShow,
  adminMarkComplete,
  adminBookAppointment,
  adminForceMarkPaid,
  adminRescheduleAppointment,
  adminDeleteAppointment,
} from '../controllers/adminAppointment';
import {
  getBmiCategories, createBmiCategory, updateBmiCategory, deleteBmiCategory,
  getActivityMultipliers, updateActivityMultiplier,
  getGoalSettings, updateGoalSetting,
  getCalorieFloors, updateCalorieFloor,
  getMedicalAdjustments, createMedicalAdjustment, updateMedicalAdjustment, deleteMedicalAdjustment,
  getGeneralSettings, updateGeneralSetting,
} from '../controllers/nutritionConfig';
import { listHealthGoals, createHealthGoal, updateHealthGoal, deleteHealthGoal } from '../controllers/healthGoals';
import { listCuisinePreferences, createCuisinePreference, updateCuisinePreference, deleteCuisinePreference } from '../controllers/cuisinePreferences';
import { listFoodAllergies, createFoodAllergy, updateFoodAllergy, deleteFoodAllergy } from '../controllers/foodAllergies';
import { listMedicalConditions, createMedicalCondition, updateMedicalCondition, deleteMedicalCondition } from '../controllers/medicalConditions';
import { listMedicines, createMedicine, updateMedicine, deleteMedicine } from '../controllers/medicines';
import { getBroadcastRecipients, sendBroadcastEmail, getBroadcastHistory, getBroadcastDetail } from '../controllers/adminBroadcast';
import { getAdminEarnings, adminCreditPlanCreditsHandler, adminCreditEarningsHandler, adminMarkRegistrationPaid, adminMarkGymOwnerRegistrationPaid } from '../controllers/adminEarnings';
import {
  adminListJobs, adminCreateJob, adminGetJob, adminUpdateJob, adminDeleteJob, adminToggleJob,
  adminListApplications, adminGetApplication, adminUpdateApplicationStatus,
} from '../controllers/career';
import {
  adminListGymOwners,
  adminGetGymOwner,
  adminVerifyGymOwner,
  adminRechargeGymOwner,
  adminToggleGymOwnerActive,
  adminDeleteGymOwner,
} from '../controllers/adminGymOwner';
import {
  adminListFranchiseEnquiries,
  adminGetFranchiseEnquiry,
  adminUpdateFranchiseEnquiryStatus,
} from '../controllers/franchise';

export const adminRouter = Router();

// POST /api/v1/admin/login
adminRouter.post('/login', adminLogin);

// POST /api/v1/admin/refresh-token
adminRouter.post('/refresh-token', refreshAdminToken);

// Profile & password — admin only
adminRouter.get('/profile', authenticate, authorize('admin'), getAdminProfile);
adminRouter.patch('/change-password', authenticate, authorize('admin'), changeAdminPassword);

// Dietitian management — admin only
adminRouter.post('/dietitians/register', authenticate, authorize('admin'), adminRegisterDietitian);
adminRouter.get('/dietitian-requests', authenticate, authorize('admin'), getDietitianRequests);
adminRouter.get('/dietitians', authenticate, authorize('admin'), getDietitianList);
adminRouter.get('/dietitian/:id', authenticate, authorize('admin'), getDietitianDetails);
adminRouter.patch('/toggle-block-dietitian', authenticate, authorize('admin'), toggleBlockDietitian);
adminRouter.delete('/delete-dietitian', authenticate, authorize('admin'), deleteDietitian);
adminRouter.patch('/dietitians/verify', authenticate, authorize('admin'), verifyDietitianHandler);

// Diet form requests — admin only
adminRouter.get('/diet-form-requests', authenticate, authorize('admin'), getDietFormRequests);
adminRouter.get('/paid-diet-charts',   authenticate, authorize('admin'), getPaidDietCharts);
adminRouter.get('/diet-form-requests/:form_id/details', authenticate, authorize('admin'), getDietChartDetails);
adminRouter.get('/diet-form-requests/:form_id/preview', authenticate, authorize('admin'), previewDietPlan);

// User management — admin only
adminRouter.get('/existing-users', authenticate, authorize('admin'), getUserList);
adminRouter.get('/user/:id', authenticate, authorize('admin'), getUserDetails);
adminRouter.patch('/toggle-block-user', authenticate, authorize('admin'), toggleBlockUser);
adminRouter.delete('/delete-user', authenticate, authorize('admin'), deleteUser);

// Earnings
adminRouter.get('/earnings', authenticate, authorize('admin'), getAdminEarnings);
adminRouter.post('/earnings/registrations/:id/mark-paid',           authenticate, authorize('admin'), adminMarkRegistrationPaid);
adminRouter.post('/earnings/gym-owner-registrations/:id/mark-paid', authenticate, authorize('admin'), adminMarkGymOwnerRegistrationPaid);

// Plan credits — credit a dietitian's plan wallet
adminRouter.post('/dietitians/:id/plan-credits', authenticate, authorize('admin'), adminCreditPlanCreditsHandler);

// Earnings credit — credit a dietitian's earnings wallet
adminRouter.post('/dietitians/:id/earnings-credit', authenticate, authorize('admin'), adminCreditEarningsHandler);

// Dashboard analytics
adminRouter.get('/dashboard-stats',                  authenticate, authorize('admin'), getDashboardStats);
adminRouter.get('/dashboard-revenue',                authenticate, authorize('admin'), getDashboardRevenue);
adminRouter.get('/dashboard-user-growth',            authenticate, authorize('admin'), getDashboardUserGrowth);
adminRouter.get('/dashboard-consultations',          authenticate, authorize('admin'), getDashboardConsultations);
adminRouter.get('/dashboard-appointment-stats',      authenticate, authorize('admin'), getDashboardAppointmentStats);
adminRouter.get('/dashboard-recent-appointments',    authenticate, authorize('admin'), getDashboardRecentAppointments);
adminRouter.get('/dashboard-recent-registrations',       authenticate, authorize('admin'), getDashboardRecentRegistrations);
adminRouter.get('/dashboard-recent-gym-registrations',       authenticate, authorize('admin'), getDashboardRecentGymRegistrations);
adminRouter.get('/dashboard-recent-course-enrollments',      authenticate, authorize('admin'), getDashboardRecentCourseEnrollments);
adminRouter.get('/dashboard-export',                 authenticate, authorize('admin'), getDashboardExport);
adminRouter.get('/system-overview',                  authenticate, authorize('admin'), getSystemOverview);

// ── Nutrition Config (admin editable calculation settings) ────────────────────
// BMI categories
adminRouter.get   ('/nutrition/bmi-categories',      authenticate, authorize('admin'), getBmiCategories);
adminRouter.post  ('/nutrition/bmi-categories',      authenticate, authorize('admin'), createBmiCategory);
adminRouter.put   ('/nutrition/bmi-categories/:id',  authenticate, authorize('admin'), updateBmiCategory);
adminRouter.delete('/nutrition/bmi-categories/:id',  authenticate, authorize('admin'), deleteBmiCategory);

// Activity multipliers (PAL values for TDEE)
adminRouter.get('/nutrition/activity-multipliers',       authenticate, authorize('admin'), getActivityMultipliers);
adminRouter.put('/nutrition/activity-multipliers/:id',   authenticate, authorize('admin'), updateActivityMultiplier);

// Goal settings (calorie offsets + protein targets per goal)
adminRouter.get('/nutrition/goal-settings',      authenticate, authorize('admin'), getGoalSettings);
adminRouter.put('/nutrition/goal-settings/:id',  authenticate, authorize('admin'), updateGoalSetting);

// Calorie floors (minimum safe calories by gender)
adminRouter.get('/nutrition/calorie-floors',     authenticate, authorize('admin'), getCalorieFloors);
adminRouter.put('/nutrition/calorie-floors/:id', authenticate, authorize('admin'), updateCalorieFloor);

// Medical condition adjustments (macro overrides + AI prompt notes)
adminRouter.get   ('/nutrition/medical-adjustments',      authenticate, authorize('admin'), getMedicalAdjustments);
adminRouter.post  ('/nutrition/medical-adjustments',      authenticate, authorize('admin'), createMedicalAdjustment);
adminRouter.put   ('/nutrition/medical-adjustments/:id',  authenticate, authorize('admin'), updateMedicalAdjustment);
adminRouter.delete('/nutrition/medical-adjustments/:id',  authenticate, authorize('admin'), deleteMedicalAdjustment);

// General settings (scalar values like carb floor, IBW thresholds, elderly age)
adminRouter.get('/nutrition/general-settings',     authenticate, authorize('admin'), getGeneralSettings);
adminRouter.put('/nutrition/general-settings/:id', authenticate, authorize('admin'), updateGeneralSetting);

// ── Admin diet plan review & delivery ────────────────────────────────────────
// Static routes before /:plan_id to avoid Express matching "manual" as an ID
adminRouter.get ('/diet-plans/manual',           authenticate, authorize('admin'), listManualDietPlansForAdmin);
adminRouter.get ('/diet-plans/manual/:plan_id',  authenticate, authorize('admin'), getManualDietPlanForAdmin);
adminRouter.get ('/diet-plans',                  authenticate, authorize('admin'), listDietPlansForAdmin);
adminRouter.get ('/diet-plans/:plan_id',         authenticate, authorize('admin'), getDietPlanForAdmin);
adminRouter.put ('/diet-plans/:plan_id',         authenticate, authorize('admin'), editDietPlan);
adminRouter.post('/diet-plans/:plan_id/send',    authenticate, authorize('admin'), sendDietPlanToUser);
adminRouter.post('/diet-plans/:plan_id/retry',   authenticate, authorize('admin'), retryDietPlanGeneration);

// ── Appointment management ────────────────────────────────────────────────────
// Static routes must be before /:id to avoid conflict
adminRouter.post('/appointments/book',                     authenticate, authorize('admin'), adminBookAppointment);
adminRouter.get ('/appointments/online',                   authenticate, authorize('admin'), adminGetOnlineAppointments);
adminRouter.get ('/appointments/offline',                  authenticate, authorize('admin'), adminGetOfflineAppointments);
adminRouter.get ('/appointments/pending-approval',         authenticate, authorize('admin'), adminGetPendingApprovalsList);
adminRouter.get ('/appointments/payment-history',          authenticate, authorize('admin'), adminGetPaymentHistoryList);
adminRouter.get ('/appointments/no-show-queue',            authenticate, authorize('admin'), adminGetNoShowQueueHandler);
adminRouter.get ('/appointments/pending-no-show-approval', authenticate, authorize('admin'), adminGetPendingNoShowApprovalsHandler);
adminRouter.get ('/appointments',                          authenticate, authorize('admin'), adminGetAppointments);
adminRouter.get ('/appointments/:id',                      authenticate, authorize('admin'), adminGetAppointmentById);
adminRouter.post('/appointments/:id/approve-payment',      authenticate, authorize('admin'), adminApprovePayment);
adminRouter.post('/appointments/:id/force-mark-paid',      authenticate, authorize('admin'), adminForceMarkPaid);
adminRouter.post('/appointments/:id/mark-complete',        authenticate, authorize('admin'), adminMarkComplete);
adminRouter.post('/appointments/:id/mark-no-show',         authenticate, authorize('admin'), adminMarkNoShow);
adminRouter.post ('/appointments/:id/approve-no-show',      authenticate, authorize('admin'), adminApproveNoShow);
adminRouter.patch ('/appointments/:id/reschedule',           authenticate, authorize('admin'), adminRescheduleAppointment);
adminRouter.delete('/appointments/:id',                      authenticate, authorize('admin'), adminDeleteAppointment);

// ── Coupon management ─────────────────────────────────────────────────────────
adminRouter.post  ('/coupons',           authenticate, authorize('admin'), adminCreateCoupon);
adminRouter.get   ('/coupons',           authenticate, authorize('admin'), adminListCoupons);
adminRouter.get   ('/coupons/:id',       authenticate, authorize('admin'), adminGetCoupon);
adminRouter.patch ('/coupons/:id',       authenticate, authorize('admin'), adminUpdateCoupon);
adminRouter.delete('/coupons/:id',       authenticate, authorize('admin'), adminDeactivateCoupon);
adminRouter.get   ('/coupons/:id/usages',authenticate, authorize('admin'), adminGetCouponUsages);
adminRouter.get   ('/coupon-usages',     authenticate, authorize('admin'), adminGetAllCouponUsages);

// ── Medicines management ──────────────────────────────────────────────────────
adminRouter.get   ('/medicines',     authenticate, authorize('admin'), listMedicines);
adminRouter.post  ('/medicines',     authenticate, authorize('admin'), createMedicine);
adminRouter.put   ('/medicines/:id', authenticate, authorize('admin'), updateMedicine);
adminRouter.delete('/medicines/:id', authenticate, authorize('admin'), deleteMedicine);

// ── Medical Conditions management ────────────────────────────────────────────
adminRouter.get   ('/medical-conditions',     authenticate, authorize('admin'), listMedicalConditions);
adminRouter.post  ('/medical-conditions',     authenticate, authorize('admin'), createMedicalCondition);
adminRouter.put   ('/medical-conditions/:id', authenticate, authorize('admin'), updateMedicalCondition);
adminRouter.delete('/medical-conditions/:id', authenticate, authorize('admin'), deleteMedicalCondition);

// ── Food Allergies management ─────────────────────────────────────────────────
adminRouter.get   ('/food-allergies',     authenticate, authorize('admin'), listFoodAllergies);
adminRouter.post  ('/food-allergies',     authenticate, authorize('admin'), createFoodAllergy);
adminRouter.put   ('/food-allergies/:id', authenticate, authorize('admin'), updateFoodAllergy);
adminRouter.delete('/food-allergies/:id', authenticate, authorize('admin'), deleteFoodAllergy);

// ── Cuisine Preferences management ───────────────────────────────────────────
adminRouter.get   ('/cuisine-preferences',     authenticate, authorize('admin'), listCuisinePreferences);
adminRouter.post  ('/cuisine-preferences',     authenticate, authorize('admin'), createCuisinePreference);
adminRouter.put   ('/cuisine-preferences/:id', authenticate, authorize('admin'), updateCuisinePreference);
adminRouter.delete('/cuisine-preferences/:id', authenticate, authorize('admin'), deleteCuisinePreference);

// ── Health Goals management ───────────────────────────────────────────────────
adminRouter.get   ('/health-goals',     authenticate, authorize('admin'), listHealthGoals);
adminRouter.post  ('/health-goals',     authenticate, authorize('admin'), createHealthGoal);
adminRouter.put   ('/health-goals/:id', authenticate, authorize('admin'), updateHealthGoal);
adminRouter.delete('/health-goals/:id', authenticate, authorize('admin'), deleteHealthGoal);

// ── Broadcast / bulk email ────────────────────────────────────────────────────
adminRouter.get ('/broadcast/recipients',    authenticate, authorize('admin'), getBroadcastRecipients);
adminRouter.post('/broadcast/send',          authenticate, authorize('admin'), sendBroadcastEmail);
adminRouter.get ('/broadcast/history',       authenticate, authorize('admin'), getBroadcastHistory);
adminRouter.get ('/broadcast/history/:id',   authenticate, authorize('admin'), getBroadcastDetail);

// ── Career / Job Postings ─────────────────────────────────────────────────────
adminRouter.get   ('/career/jobs',                        authenticate, authorize('admin'), adminListJobs);
adminRouter.post  ('/career/jobs',                        authenticate, authorize('admin'), adminCreateJob);
adminRouter.get   ('/career/jobs/:id',                    authenticate, authorize('admin'), adminGetJob);
adminRouter.put   ('/career/jobs/:id',                    authenticate, authorize('admin'), adminUpdateJob);
adminRouter.delete('/career/jobs/:id',                    authenticate, authorize('admin'), adminDeleteJob);
adminRouter.patch ('/career/jobs/:id/toggle',             authenticate, authorize('admin'), adminToggleJob);
adminRouter.get   ('/career/applications',                authenticate, authorize('admin'), adminListApplications);
adminRouter.get   ('/career/applications/:id',            authenticate, authorize('admin'), adminGetApplication);
adminRouter.patch ('/career/applications/:id/status',     authenticate, authorize('admin'), adminUpdateApplicationStatus);

// ── Course management ─────────────────────────────────────────────────────────
adminRouter.get  ('/course/stats',                    authenticate, authorize('admin'), adminCourseStats);
adminRouter.get  ('/course/enquiries',                authenticate, authorize('admin'), adminListEnquiries);
adminRouter.get  ('/course/enquiries/:id',            authenticate, authorize('admin'), adminGetEnquiry);
adminRouter.patch('/course/enquiries/:id/status',     authenticate, authorize('admin'), adminUpdateEnquiryStatus);
adminRouter.get  ('/course/enrollments',              authenticate, authorize('admin'), adminListEnrollments);
adminRouter.get  ('/course/enrollments/:id',          authenticate, authorize('admin'), adminGetEnrollment);

// ── Courses CRUD ───────────────────────────────────────────────────────────────
adminRouter.get   ('/courses',           authenticate, authorize('admin'), adminListCourses);
adminRouter.post  ('/courses',           authenticate, authorize('admin'), adminCreateCourse);
adminRouter.get   ('/courses/:id',       authenticate, authorize('admin'), adminGetCourse);
adminRouter.patch ('/courses/:id',       authenticate, authorize('admin'), adminUpdateCourse);
adminRouter.delete('/courses/:id',       authenticate, authorize('admin'), adminDeleteCourse);
adminRouter.patch ('/courses/:id/toggle',authenticate, authorize('admin'), adminToggleCourse);

// Course Lectures (legacy flat routes — kept for backward compat)
adminRouter.get   ('/courses/:courseId/lectures',            authenticate, authorize('admin'), adminListLectures);
adminRouter.post  ('/courses/:courseId/lectures',            authenticate, authorize('admin'), lectureUpload.single('ppt_file'), handleMulterError, adminCreateLecture);
adminRouter.patch ('/courses/:courseId/lectures/:id',        authenticate, authorize('admin'), lectureUpload.single('ppt_file'), handleMulterError, adminUpdateLecture);
adminRouter.delete('/courses/:courseId/lectures/:id',        authenticate, authorize('admin'), adminDeleteLecture);
adminRouter.patch ('/courses/:courseId/lectures/:id/toggle', authenticate, authorize('admin'), adminToggleLecture);

// Course Sections
adminRouter.get   ('/courses/:courseId/content',                           authenticate, authorize('admin'), adminGetCourseContent);
adminRouter.get   ('/courses/:courseId/sections',                          authenticate, authorize('admin'), adminListSections);
adminRouter.post  ('/courses/:courseId/sections',                          authenticate, authorize('admin'), adminCreateSection);
adminRouter.patch ('/courses/:courseId/sections/:sectionId',               authenticate, authorize('admin'), adminUpdateSection);
adminRouter.delete('/courses/:courseId/sections/:sectionId',               authenticate, authorize('admin'), adminDeleteSection);
adminRouter.patch ('/courses/:courseId/sections/:sectionId/toggle',        authenticate, authorize('admin'), adminToggleSection);

// Course Lectures (section-based)
adminRouter.post  ('/courses/:courseId/sections/:sectionId/lectures',             authenticate, authorize('admin'), lectureUpload.single('ppt_file'), handleMulterError, adminCreateLectureInSection);
adminRouter.patch ('/courses/:courseId/sections/:sectionId/lectures/:id',         authenticate, authorize('admin'), lectureUpload.single('ppt_file'), handleMulterError, adminUpdateLectureInSection);
adminRouter.delete('/courses/:courseId/sections/:sectionId/lectures/:id',         authenticate, authorize('admin'), adminDeleteLectureInSection);
adminRouter.patch ('/courses/:courseId/sections/:sectionId/lectures/:id/toggle',  authenticate, authorize('admin'), adminToggleLectureInSection);

// ── Gym Owner management ──────────────────────────────────────────────────────
adminRouter.get   ('/gym-owners',                      authenticate, authorize('admin'), adminListGymOwners);
adminRouter.get   ('/gym-owners/:id',                  authenticate, authorize('admin'), adminGetGymOwner);
adminRouter.post  ('/gym-owners/:id/verify',           authenticate, authorize('admin'), adminVerifyGymOwner);
adminRouter.post  ('/gym-owners/:id/recharge',         authenticate, authorize('admin'), adminRechargeGymOwner);
adminRouter.patch ('/gym-owners/:id/toggle-active',    authenticate, authorize('admin'), adminToggleGymOwnerActive);
adminRouter.delete('/gym-owners/:id',                  authenticate, authorize('admin'), adminDeleteGymOwner);

// ── Franchise Enquiries ───────────────────────────────────────────────────────
adminRouter.get  ('/franchise-enquiries',           authenticate, authorize('admin'), adminListFranchiseEnquiries);
adminRouter.get  ('/franchise-enquiries/:id',       authenticate, authorize('admin'), adminGetFranchiseEnquiry);
adminRouter.patch('/franchise-enquiries/:id/status',authenticate, authorize('admin'), adminUpdateFranchiseEnquiryStatus);
