import { query, execute } from '../config/database';
import { buildAvailableDates, firstAvailable } from '../utils/availability';

export interface DegreeEntry {
  degree: string;
  institute: string;
  year: string | null;
}

export interface AwardEntry {
  title: string;
  organization: string;
  year: string | null;
}

export interface Dietitian {
  id: number;
  user_id: number;
  state: string;
  city: string;
  registration_number: string | null;
  experience: string;
  specialization: string[] | string | null;
  date_of_birth: string | null;
  gender: string | null;
  bio: string | null;
  languages: string[] | string | null;
  services: string[] | string | null;
  degrees: DegreeEntry[] | string | null;
  awards: AwardEntry[] | string | null;
  availability: Record<string, string[]> | string | null;
  profile_photo: string | null;
  logo_url: string | null;
  degree_certificate: string | null;
  registration_certificate: string | null;
  id_proof: string | null;
  experience_certificate: string | null;
  is_verified: boolean;
  subscription_status: 'pending_approval' | 'trial' | 'active' | 'expired';
  trial_starts_at: Date | null;
  trial_ends_at: Date | null;
  activated_at: Date | null;
  clinic_address: string | null;
  clinic_pincode: string | null;
  clinic_lat: number | null;
  clinic_lng: number | null;
  is_online: boolean;
  sync_offline_slots: boolean;
  appointment_fee: number;
  appointment_currency: string;
  earnings_balance: number;
  plan_credits: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateDietitianData {
  user_id: number;
  state: string;
  city: string;
  registration_number: string | null;
  experience: string;
  specialization: string[];
  degrees?: DegreeEntry[] | null;
  date_of_birth?: string | null;
  gender?: string | null;
  bio?: string | null;
  languages?: string[] | null;
  services?: string[] | null;
  awards?: AwardEntry[] | null;
  availability?: Record<string, string[]> | null;
  profile_photo?: string | null;
  degree_certificate?: string | null;
  registration_certificate?: string | null;
  id_proof?: string | null;
  experience_certificate?: string | null;
}

export interface UpdateDietitianData {
  state?: string;
  city?: string;
  experience?: string;
  specialization?: string[];
  degrees?: DegreeEntry[] | null;
  date_of_birth?: string | null;
  gender?: string | null;
  bio?: string | null;
  languages?: string[] | null;
  services?: string[] | null;
  awards?: AwardEntry[] | null;
  availability?: Record<string, string[]> | null;
  profile_photo?: string | null;
  logo_url?: string | null;
  degree_certificate?: string | null;
  registration_certificate?: string | null;
  id_proof?: string | null;
  experience_certificate?: string | null;
  clinic_address?: string | null;
  clinic_pincode?: string | null;
  clinic_lat?: number | null;
  clinic_lng?: number | null;
  appointment_fee?: number;
  appointment_currency?: string;
}

export interface DietitianWithUser extends Dietitian {
  full_name: string;
  email: string | null;
  phone_code: string | null;
  phone_number: string | null;
  is_active: boolean;
  avatar_url: string | null;
  avg_rating?: number;
  review_count?: number;
}

const toJson = (val: unknown) => (val != null ? JSON.stringify(val) : null);

export const parseJson = <T>(val: T | string | null): T | null => {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    try { return JSON.parse(val) as T; } catch { return null; }
  }
  return val as T;
};

export const formatDietitianRow = (d: DietitianWithUser) => ({
  id: d.id,
  user_id: d.user_id,
  full_name: d.full_name,
  email: d.email,
  phone_code: d.phone_code,
  phone_number: d.phone_number,
  avatar_url: d.avatar_url,
  is_active: d.is_active,
  date_of_birth: d.date_of_birth ?? null,
  gender: d.gender ?? null,
  bio: d.bio ?? null,
  state: d.state,
  city: d.city,
  clinic_address: d.clinic_address ?? null,
  clinic_pincode: d.clinic_pincode ?? null,
  clinic_lat: d.clinic_lat ?? null,
  clinic_lng: d.clinic_lng ?? null,
  registration_number: d.registration_number,
  experience: d.experience,
  specialization: parseJson<string[]>(d.specialization) ?? [],
  languages: parseJson<string[]>(d.languages) ?? [],
  services: parseJson<string[]>(d.services) ?? [],
  degrees: parseJson<DegreeEntry[]>(d.degrees) ?? [],
  awards: parseJson<AwardEntry[]>(d.awards) ?? [],
  availability: parseJson<Record<string, string[]>>(d.availability) ?? null,
  is_verified: d.is_verified,
  subscription_status: d.subscription_status,
  access_type: (() => {
    if (d.subscription_status === 'active' && d.activated_at) return 'paid';
    if (d.subscription_status === 'active') return 'paid';
    if (d.subscription_status === 'trial') return 'trial';
    if (d.subscription_status === 'expired') return 'expired';
    return 'pending';
  })(),
  trial_starts_at: d.trial_starts_at ?? null,
  trial_ends_at: d.trial_ends_at ?? null,
  activated_at: d.activated_at ?? null,
  is_online: d.is_online,
  appointment_fee: Number(d.appointment_fee ?? 0),
  appointment_currency: d.appointment_currency ?? 'INR',
  documents: {
    profile_photo: d.profile_photo,
    logo_url: d.logo_url ?? null,
    degree_certificate: d.degree_certificate,
    registration_certificate: d.registration_certificate,
    id_proof: d.id_proof,
    experience_certificate: d.experience_certificate,
  },
  created_at: d.created_at,
  updated_at: d.updated_at,
});

// Card-shaped row for the public /dietitians grid.
export const formatDietitianCard = (d: DietitianWithUser, days = 14) => {
  const specialization = parseJson<string[]>(d.specialization) ?? [];
  const languages = parseJson<string[]>(d.languages) ?? [];
  const schedule = parseJson<Record<string, string[]>>(d.availability);
  const availableDates = buildAvailableDates(schedule, days);
  return {
    id: d.id,
    full_name: d.full_name,
    title: specialization[0] ?? 'Dietitian / Nutritionist',
    avatar_url: d.profile_photo ?? null,
    rating: Number(d.avg_rating ?? 0),
    reviews: Number(d.review_count ?? 0),
    experience: d.experience,
    location: [d.city, d.state].filter(Boolean).join(', '),
    city: d.city,
    state: d.state,
    clinic_address: d.clinic_address ?? null,
    clinic_pincode: d.clinic_pincode ?? null,
    specialization,
    languages,
    next_available: firstAvailable(availableDates),
    available_dates: availableDates,
    availability: d.is_online ? 'online' : 'offline',
    is_verified: d.is_verified,
    appointment_fee: Number(d.appointment_fee ?? 0),
    appointment_currency: d.appointment_currency ?? 'INR',
  };
};

// Public profile shape — full details WITHOUT sensitive fields (email, phone,
// id proofs / certificates, registration number).
export const formatDietitianPublic = (
  d: DietitianWithUser,
  days = 30,
  bookedSlots: { appointment_date: string; slot: string }[] = [],
) => {
  const specialization = parseJson<string[]>(d.specialization) ?? [];
  const schedule = parseJson<Record<string, string[]>>(d.availability);
  const availableDates = buildAvailableDates(schedule, days);

  const bookedMap = new Map<string, Set<string>>();
  for (const b of bookedSlots) {
    if (!bookedMap.has(b.appointment_date)) bookedMap.set(b.appointment_date, new Set());
    bookedMap.get(b.appointment_date)!.add(b.slot);
  }

  const availableDatesWithBooked = availableDates.map((entry) => ({
    ...entry,
    booked_slots: [...(bookedMap.get(entry.date) ?? [])],
  }));

  return {
    id: d.id,
    full_name: d.full_name,
    title: specialization[0] ?? 'Dietitian / Nutritionist',
    avatar_url: d.profile_photo ?? null,
    gender: d.gender ?? null,
    about: d.bio ?? null,
    location: [d.city, d.state].filter(Boolean).join(', '),
    city: d.city,
    state: d.state,
    clinic_address: d.clinic_address ?? null,
    clinic_pincode: d.clinic_pincode ?? null,
    experience: d.experience,
    specialization,
    languages: parseJson<string[]>(d.languages) ?? [],
    services: parseJson<string[]>(d.services) ?? [],
    education: parseJson<DegreeEntry[]>(d.degrees) ?? [],
    awards: parseJson<AwardEntry[]>(d.awards) ?? [],
    slots: schedule ?? null,
    available_dates: availableDatesWithBooked,
    next_available: firstAvailable(availableDates),
    availability: d.is_online ? 'online' : 'offline',
    is_verified: d.is_verified,
    is_online: d.is_online,
    rating: Number(d.avg_rating ?? 0),
    reviews: Number(d.review_count ?? 0),
    reviewsList: [] as unknown[],
    appointment_fee: Number(d.appointment_fee ?? 0),
    appointment_currency: d.appointment_currency ?? 'INR',
    consultations: 0,
    created_at: d.created_at,
  };
};

const DIETITIAN_USER_SELECT = `
  SELECT
    d.id, d.user_id, d.state, d.city,
    d.clinic_address, d.clinic_pincode, d.clinic_lat, d.clinic_lng,
    d.registration_number,
    d.experience, d.specialization, d.date_of_birth, d.gender, d.bio,
    d.languages, d.services, d.degrees, d.awards, d.availability,
    d.profile_photo, d.logo_url, d.degree_certificate, d.registration_certificate,
    d.id_proof, d.experience_certificate, d.is_verified,
    d.subscription_status, d.trial_starts_at, d.trial_ends_at, d.activated_at,
    d.is_online, d.sync_offline_slots,
    d.appointment_fee, d.appointment_currency, d.created_at, d.updated_at,
    u.full_name, u.email, u.phone_code, u.phone_number, u.is_active, u.avatar_url,
    COALESCE(r.avg_rating, 0) AS avg_rating,
    COALESCE(r.review_count, 0) AS review_count
  FROM dietitians d
  JOIN users u ON d.user_id = u.id
  LEFT JOIN (
    SELECT dietitian_id,
           ROUND(AVG(user_rating), 1) AS avg_rating,
           COUNT(user_rating) AS review_count
    FROM appointments
    WHERE user_rating IS NOT NULL
    GROUP BY dietitian_id
  ) r ON r.dietitian_id = d.id
  WHERE u.is_delete = 0
`;

export const findDietitianByUserId = async (user_id: number) => {
  const rows = await query<Dietitian>('SELECT * FROM dietitians WHERE user_id = ? LIMIT 1', [user_id]);
  return rows[0] ?? null;
};

export const findDietitianByRegistrationNumber = async (registration_number: string) => {
  const rows = await query<Dietitian>('SELECT * FROM dietitians WHERE registration_number = ? LIMIT 1', [registration_number]);
  return rows[0] ?? null;
};

export interface AdminDietitianFilters {
  page: number;
  limit: number;
  is_verified: 0 | 1;
  search?: string;
  status?: string;
  subscriptionStatus?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: string;
}

export const getDietitiansPaginated = async (filters: AdminDietitianFilters) => {
  const { page, limit, is_verified, search, status, subscriptionStatus, startDate, endDate, sortBy, sortOrder } = filters;
  const offset = (page - 1) * limit;

  const conditions: string[] = ['u.is_delete = 0', `d.is_verified = ${is_verified}`];
  const params: unknown[] = [];

  if (search) {
    const like = `%${search}%`;
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone_number LIKE ?)');
    params.push(like, like, like);
  }

  if (status === 'active') {
    conditions.push('u.is_active = 1');
  } else if (status === 'blocked') {
    conditions.push('u.is_active = 0');
  }

  if (subscriptionStatus) {
    conditions.push('d.subscription_status = ?');
    params.push(subscriptionStatus);
  }

  if (startDate) { conditions.push('DATE(d.created_at) >= ?'); params.push(startDate); }
  if (endDate)   { conditions.push('DATE(d.created_at) <= ?'); params.push(endDate); }

  const VALID_SORT: Record<string, string> = { full_name: 'u.full_name', created_at: 'd.created_at' };
  const sortField = VALID_SORT[sortBy ?? ''] ?? 'd.created_at';
  const order = sortOrder?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const where = conditions.join(' AND ');

  const [rows, countRows] = await Promise.all([
    query<DietitianWithUser>(
      `SELECT
        d.id, d.user_id, d.state, d.city, d.registration_number,
        d.experience, d.specialization, d.date_of_birth, d.gender, d.bio,
        d.languages, d.services, d.degrees, d.awards, d.availability,
        d.profile_photo, d.logo_url, d.degree_certificate, d.registration_certificate,
        d.id_proof, d.experience_certificate, d.is_verified,
        d.subscription_status, d.trial_starts_at, d.trial_ends_at, d.activated_at,
        d.is_online,
        d.appointment_fee, d.appointment_currency, d.created_at, d.updated_at,
        u.full_name, u.email, u.phone_code, u.phone_number, u.is_active, u.avatar_url
       FROM dietitians d
       JOIN users u ON d.user_id = u.id
       WHERE ${where}
       ORDER BY ${sortField} ${order}
       LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM dietitians d JOIN users u ON d.user_id = u.id WHERE ${where}`,
      params,
    ),
  ]);

  return { rows, total: countRows[0]?.total ?? 0 };
};

export const findDietitianById = async (id: number) => {
  const rows = await query<DietitianWithUser>(
    `${DIETITIAN_USER_SELECT} AND d.id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
};

// Public lookup — only a verified, active dietitian who has set a fee and availability
export const findPublicDietitianById = async (id: number) => {
  const rows = await query<DietitianWithUser>(
    `${DIETITIAN_USER_SELECT}
      AND d.id = ?
      AND d.is_verified = 1
      AND u.is_active = 1
      AND d.appointment_fee > 0
      AND d.availability IS NOT NULL
      AND JSON_LENGTH(d.availability) > 0
     LIMIT 1`,
    [id],
  );
  return rows[0] ?? null;
};

export interface DietitianListFilters {
  search?: string;
  specialization?: string;
  gender?: string;
  location?: string;
  language?: string;
  minExperience?: number;
  maxExperience?: number;
  minFee?: number;
  maxFee?: number;
  availableNow?: boolean;
  sort?: 'top_rated' | 'most_reviewed' | 'available_now' | 'experience';
  page: number;
  limit: number;
}

// Public listing of approved dietitians with server-side search / filters / sort / pagination
export const listPublicDietitians = async (filters: DietitianListFilters) => {
  const conditions: string[] = [
    'd.is_verified = 1',
    'u.is_active = 1',
    'd.is_online = 1',
    'd.appointment_fee > 0',
    'd.availability IS NOT NULL AND JSON_LENGTH(d.availability) > 0',
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const params: any[] = [];

  if (filters.search) {
    const like = `%${filters.search}%`;
    conditions.push(
      `(u.full_name LIKE ? OR d.city LIKE ? OR d.state LIKE ? OR JSON_SEARCH(d.specialization, 'one', ?) IS NOT NULL)`,
    );
    params.push(like, like, like, like);
  }
  if (filters.specialization) {
    conditions.push(`JSON_SEARCH(d.specialization, 'one', ?) IS NOT NULL`);
    params.push(filters.specialization);
  }
  if (filters.gender) {
    conditions.push(`LOWER(d.gender) = LOWER(?)`);
    params.push(filters.gender);
  }
  if (filters.location) {
    const like = `%${filters.location}%`;
    conditions.push(`(d.city LIKE ? OR d.state LIKE ?)`);
    params.push(like, like);
  }
  if (filters.language) {
    conditions.push(`JSON_SEARCH(d.languages, 'one', ?) IS NOT NULL`);
    params.push(filters.language);
  }
  if (filters.minExperience != null) {
    conditions.push(`CAST(d.experience AS UNSIGNED) >= ?`);
    params.push(filters.minExperience);
  }
  if (filters.maxExperience != null) {
    conditions.push(`CAST(d.experience AS UNSIGNED) <= ?`);
    params.push(filters.maxExperience);
  }
  if (filters.minFee != null) {
    conditions.push(`d.appointment_fee >= ?`);
    params.push(filters.minFee);
  }
  if (filters.maxFee != null) {
    conditions.push(`d.appointment_fee <= ?`);
    params.push(filters.maxFee);
  }
  if (filters.availableNow) {
    conditions.push(`d.is_online = 1`);
  }

  const where = conditions.join(' AND ');

  const orderBy = (() => {
    switch (filters.sort) {
      case 'available_now':
        return 'd.sort_order ASC, d.is_online DESC, d.created_at DESC';
      case 'experience':
        return 'd.sort_order ASC, CAST(d.experience AS UNSIGNED) DESC, d.created_at DESC';
      case 'top_rated':
        return 'd.sort_order ASC, avg_rating DESC, review_count DESC, d.is_online DESC, d.created_at DESC';
      case 'most_reviewed':
        return 'd.sort_order ASC, review_count DESC, avg_rating DESC, d.is_online DESC, d.created_at DESC';
      default:
        return 'd.sort_order ASC, d.created_at DESC';
    }
  })();

  const offset = (filters.page - 1) * filters.limit;

  const rows = await query<DietitianWithUser>(
    `${DIETITIAN_USER_SELECT} AND ${where} ORDER BY ${orderBy} LIMIT ${filters.limit} OFFSET ${offset}`,
    params,
  );
  const countRows = await query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM dietitians d JOIN users u ON d.user_id = u.id WHERE u.is_delete = 0 AND ${where}`,
    params,
  );
  return { rows, total: countRows[0]?.total ?? 0 };
};

// Distinct specializations across approved dietitians, with a count of how many offer each
export const getDistinctSpecializations = async () => {
  return query<{ name: string; count: number }>(
    `SELECT spec.value AS name, COUNT(*) AS count
       FROM dietitians d
       JOIN users u ON d.user_id = u.id
       JOIN JSON_TABLE(d.specialization, '$[*]' COLUMNS (value VARCHAR(200) PATH '$')) spec
      WHERE u.is_delete = 0 AND d.is_verified = 1 AND u.is_active = 1
        AND d.appointment_fee > 0
        AND d.availability IS NOT NULL AND JSON_LENGTH(d.availability) > 0
        AND spec.value IS NOT NULL AND spec.value <> ''
      GROUP BY spec.value
      ORDER BY count DESC, name ASC`,
  );
};

export const verifyDietitian = async (id: number) => {
  // Only start trial if the dietitian hasn't already paid (status = 'active').
  // Without this guard, admin verifying after payment overwrites 'active' → 'trial'.
  await execute(
    `UPDATE dietitians
        SET is_verified = 1,
            subscription_status     = IF(subscription_status = 'active', 'active', 'trial'),
            trial_starts_at         = IF(subscription_status = 'active', trial_starts_at, NOW()),
            trial_ends_at           = IF(subscription_status = 'active', trial_ends_at,   DATE_ADD(NOW(), INTERVAL 7 DAY))
      WHERE id = ?`,
    [id],
  );
};


export const activateDietitianSubscription = async (id: number) => {
  await execute(
    `UPDATE dietitians
        SET subscription_status = 'active', activated_at = NOW()
      WHERE id = ?`,
    [id],
  );
};

export const expireTrialDietitians = async (): Promise<number> => {
  const result = await execute(
    `UPDATE dietitians
        SET subscription_status = 'expired'
      WHERE subscription_status = 'trial'
        AND trial_ends_at IS NOT NULL
        AND trial_ends_at < NOW()`,
    [],
  );
  return result.affectedRows ?? 0;
};

export const createDietitian = async (data: CreateDietitianData) => {
  const result = await execute(
    `INSERT INTO dietitians
      (user_id, state, city, registration_number, experience, specialization,
       degrees, date_of_birth, gender, bio, languages, services, awards, availability,
       profile_photo, degree_certificate, registration_certificate, id_proof, experience_certificate)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.user_id,
      data.state,
      data.city,
      data.registration_number,
      data.experience,
      toJson(data.specialization),
      toJson(data.degrees ?? null),
      data.date_of_birth ?? null,
      data.gender ?? null,
      data.bio ?? null,
      toJson(data.languages),
      toJson(data.services),
      toJson(data.awards),
      toJson(data.availability),
      data.profile_photo ?? null,
      data.degree_certificate ?? null,
      data.registration_certificate ?? null,
      data.id_proof ?? null,
      data.experience_certificate ?? null,
    ],
  );
  const rows = await query<Dietitian>('SELECT * FROM dietitians WHERE id = ? LIMIT 1', [result.insertId]);
  return rows[0] ?? null;
};

export const setDietitianOnlineStatus = async (id: number, isOnline: boolean) => {
  await execute('UPDATE dietitians SET is_online = ? WHERE id = ?', [isOnline ? 1 : 0, id]);
};

export const setSyncOfflineSlots = async (id: number, enabled: boolean) => {
  await execute('UPDATE dietitians SET sync_offline_slots = ? WHERE id = ?', [enabled ? 1 : 0, id]);
};

export const updateDietitian = async (id: number, data: UpdateDietitianData) => {
  const jsonFields = new Set(['specialization', 'degrees', 'languages', 'services', 'awards', 'availability']);
  const fields = Object.keys(data).map((k) => `${k} = ?`).join(', ');
  const values = [
    ...Object.entries(data).map(([k, v]) => jsonFields.has(k) ? toJson(v) : v),
    id,
  ];
  await execute(`UPDATE dietitians SET ${fields} WHERE id = ?`, values);
  return findDietitianById(id);
};
