import { query, execute } from '../config/database';

export type NotificationType = 'appointment' | 'diet_plan' | 'payment' | 'general';

export interface Notification {
  id: number;
  user_id: number;
  title: string;
  body: string;
  type: NotificationType;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: Date;
}

export interface CreateNotificationData {
  user_id: number;
  title: string;
  body: string;
  type?: NotificationType;
  data?: Record<string, unknown> | null;
}

export const createNotification = async (data: CreateNotificationData): Promise<number> => {
  const result = await execute(
    `INSERT INTO notifications (user_id, title, body, type, data)
     VALUES (?, ?, ?, ?, ?)`,
    [
      data.user_id,
      data.title,
      data.body,
      data.type ?? 'general',
      data.data ? JSON.stringify(data.data) : null,
    ],
  );
  return (result as any).insertId as number;
};

export const getUserNotifications = async (
  userId: number,
  page = 1,
  limit = 20,
): Promise<{ notifications: Notification[]; total: number }> => {
  const offset = (page - 1) * limit;

  const [notifications, countRows] = await Promise.all([
    query<Notification>(
      `SELECT id, user_id, title, body, type, data, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset],
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?`,
      [userId],
    ),
  ]);

  return {
    notifications: notifications.map(n => ({
      ...n,
      data: n.data ? (typeof n.data === 'string' ? JSON.parse(n.data) : n.data) : null,
    })),
    total: countRows[0]?.total ?? 0,
  };
};

export const markNotificationRead = async (id: number, userId: number): Promise<void> => {
  await execute(
    `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`,
    [id, userId],
  );
};

export const markAllNotificationsRead = async (userId: number): Promise<void> => {
  await execute(
    `UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`,
    [userId],
  );
};

export const getUnreadCount = async (userId: number): Promise<number> => {
  const rows = await query<{ count: number }>(
    `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`,
    [userId],
  );
  return rows[0]?.count ?? 0;
};
