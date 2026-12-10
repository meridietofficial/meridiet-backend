import { Router } from 'express';
import { listCourses, getCourse, sendCourseOtp, submitCourseEnquiry, submitCourseEnrollment, createCourseOrder, verifyCoursePayment, coursePaymentFailed } from '../controllers/course';

export const courseRouter = Router();

courseRouter.get ('/',                      listCourses);
courseRouter.get ('/:slug',                 getCourse);
courseRouter.post('/send-otp',              sendCourseOtp);
courseRouter.post('/enquiry',               submitCourseEnquiry);
courseRouter.post('/enroll',                submitCourseEnrollment);
courseRouter.post('/payment/create-order',  createCourseOrder);
courseRouter.post('/payment/verify',        verifyCoursePayment);
courseRouter.post('/payment/failed',        coursePaymentFailed);
