import { Router } from 'express';
import {
  getUserProfile,
  updateUserProfile,
  changeUserPassword,
  deleteUserAccount,
  registerDeviceToken,
  getNotifications,
  getNotificationUnreadCount,
  markOneNotificationRead,
  markAllNotificationsAsRead,
} from '../controllers/user';
import { authenticate } from '../middlewares/authenticate';

export const userRouter = Router();

// GET  /api/v1/user/profile
userRouter.get('/profile', authenticate, getUserProfile);

// PUT  /api/v1/user/profile
userRouter.put('/profile', authenticate, updateUserProfile);

// PUT  /api/v1/user/change-password
userRouter.put('/change-password', authenticate, changeUserPassword);

// DELETE /api/v1/user/account
userRouter.delete('/account', authenticate, deleteUserAccount);

// POST /api/v1/user/device-token
userRouter.post('/device-token', authenticate, registerDeviceToken);

// GET  /api/v1/user/notifications/unread-count  — must be before /:id/read
userRouter.get('/notifications/unread-count', authenticate, getNotificationUnreadCount);

// GET  /api/v1/user/notifications?page=1
userRouter.get('/notifications', authenticate, getNotifications);

// PATCH /api/v1/user/notifications/read-all
userRouter.patch('/notifications/read-all', authenticate, markAllNotificationsAsRead);

// PATCH /api/v1/user/notifications/:id/read
userRouter.patch('/notifications/:id/read', authenticate, markOneNotificationRead);
