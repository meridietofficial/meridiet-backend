import { query } from '../config/database';
import { createNotification, type NotificationType } from '../models/Notification';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface SendPushOptions {
  userId: number;
  title: string;
  body: string;
  type?: NotificationType;
  data?: Record<string, unknown>;
}

async function getDeviceToken(userId: number): Promise<string | null> {
  const rows = await query<{ device_tokens: string | null }>(
    `SELECT device_tokens FROM users WHERE id = ? AND is_delete = 0 LIMIT 1`,
    [userId],
  );
  return rows[0]?.device_tokens ?? null;
}

async function sendExpoPush(token: string, title: string, body: string, data?: Record<string, unknown>): Promise<void> {
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Accept':        'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      body: JSON.stringify({
        to:    token,
        title,
        body,
        data:  data ?? {},
        sound: 'default',
        badge: 1,
      }),
    });

    if (!res.ok) {
      console.error('[push] Expo API error:', res.status, await res.text());
      return;
    }

    const json = await res.json() as { data?: { status: string; message?: string } };
    if (json.data?.status === 'error') {
      console.error('[push] Expo push error:', json.data.message);
    }
  } catch (err) {
    console.error('[push] Failed to send push notification:', err);
  }
}

/**
 * Save notification to DB and send push if the user has a device token.
 * Never throws — all errors are logged and swallowed so callers don't fail.
 */
export async function notify(options: SendPushOptions): Promise<void> {
  try {
    const { userId, title, body, type = 'general', data } = options;

    // Always save to DB (notification history)
    await createNotification({ user_id: userId, title, body, type, data: data ?? null });

    // Send push only if device token exists
    const token = await getDeviceToken(userId);
    if (token) {
      // Merge type into data so the app can show the right icon
      await sendExpoPush(token, title, body, { ...(data ?? {}), type });
    }
  } catch (err) {
    console.error('[push] notify() error:', err);
  }
}
