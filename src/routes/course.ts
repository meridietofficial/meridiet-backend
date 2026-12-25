import { Router } from 'express';
import { listCourses, getCourse, sendCourseOtp, submitCourseEnquiry, submitCourseEnrollment, enrollAuthenticatedUser, createCourseOrder, verifyCoursePayment, coursePaymentFailed, getMyEnrollments } from '../controllers/course';
import { authenticate } from '../middlewares/authenticate';

export const courseRouter = Router();

courseRouter.get ('/my-enrollments',        authenticate, getMyEnrollments);
courseRouter.get ('/',                      listCourses);
courseRouter.get ('/:slug',                 getCourse);
courseRouter.post('/send-otp',              sendCourseOtp);
courseRouter.post('/enquiry',               submitCourseEnquiry);
courseRouter.post('/enroll',                submitCourseEnrollment);
courseRouter.post('/enroll-auth',           authenticate, enrollAuthenticatedUser);
courseRouter.post('/payment/create-order',  createCourseOrder);
courseRouter.post('/payment/verify',        verifyCoursePayment);
courseRouter.post('/payment/failed',        coursePaymentFailed);
