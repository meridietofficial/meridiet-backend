import { query, execute } from '../config/database';

// Generic key/value app settings (consultation fee, currency, ...)
export const getSetting = async (key: string): Promise<string | null> => {
  const rows = await query<{ value: string }>(
    'SELECT value FROM app_settings WHERE `key` = ? LIMIT 1',
    [key],
  );
  return rows[0]?.value ?? null;
};

export const setSetting = async (key: string, value: string) => {
  await execute(
    'INSERT INTO app_settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
    [key, value],
  );
};

// The single global consultation fee used across the whole site
export const getConsultationFee = async () => {
  const [feeRaw, currency] = await Promise.all([
    getSetting('consultation_fee'),
    getSetting('currency'),
  ]);
  return {
    amount: feeRaw != null ? Number(feeRaw) : 0,
    currency: currency ?? 'INR',
  };
};

// Course enrollment fee (seeded as 24999 in migration 080)
export const getCourseFee = async (): Promise<number> => {
  const raw = await getSetting('course_fee');
  return raw != null ? Number(raw) : 24999;
};

// Dietitian one-time registration fee (seeded as 999 in migration 083)
export const getDietitianRegistrationFee = async (): Promise<number> => {
  const raw = await getSetting('dietitian_registration_fee');
  if (raw == null) throw new Error('dietitian_registration_fee is not configured in app_settings');
  return Number(raw);
};

// Gym owner annual registration fee (seeded as 999 in migration 129)
export const getGymOwnerRegistrationFee = async (): Promise<number> => {
  const raw = await getSetting('gym_owner_registration_fee');
  if (raw == null) throw new Error('gym_owner_registration_fee is not configured in app_settings');
  return Number(raw);
};
