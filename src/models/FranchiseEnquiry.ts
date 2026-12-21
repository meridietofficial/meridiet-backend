import { query, execute } from '../config/database';

export interface FranchiseEnquiry {
  id: number;
  full_name: string;
  phone: string;
  city: string;
  space: string | null;
  timeline: string | null;
  questions: string | null;
  status: 'new' | 'reviewing' | 'contacted' | 'closed';
  admin_notes: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateFranchiseEnquiryData {
  full_name: string;
  phone: string;
  city: string;
  space?: string | null;
  timeline?: string | null;
  questions?: string | null;
}

export const createFranchiseEnquiry = async (data: CreateFranchiseEnquiryData) => {
  const result = await execute(
    `INSERT INTO franchise_enquiries (full_name, phone, city, space, timeline, questions)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.full_name, data.phone, data.city, data.space ?? null, data.timeline ?? null, data.questions ?? null],
  );
  const rows = await query<FranchiseEnquiry>(
    'SELECT * FROM franchise_enquiries WHERE id = ? LIMIT 1',
    [result.insertId],
  );
  return rows[0] ?? null;
};

export const listFranchiseEnquiries = async (opts: {
  page: number;
  limit: number;
  status?: string;
  search?: string;
}) => {
  const { page, limit, status, search } = opts;
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(status);
  }
  if (search) {
    conditions.push('(full_name LIKE ? OR phone LIKE ? OR city LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows, rows] = await Promise.all([
    query<{ total: number }>(`SELECT COUNT(*) AS total FROM franchise_enquiries ${where}`, params),
    query<FranchiseEnquiry>(
      `SELECT * FROM franchise_enquiries ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
  ]);

  return {
    total: countRows[0]?.total ?? 0,
    rows,
  };
};

export const getFranchiseEnquiry = async (id: number) => {
  const rows = await query<FranchiseEnquiry>(
    'SELECT * FROM franchise_enquiries WHERE id = ? LIMIT 1',
    [id],
  );
  return rows[0] ?? null;
};

export const updateFranchiseEnquiryStatus = async (
  id: number,
  status: FranchiseEnquiry['status'],
  admin_notes?: string | null,
) => {
  await execute(
    `UPDATE franchise_enquiries SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?`,
    [status, admin_notes ?? null, id],
  );
  return getFranchiseEnquiry(id);
};
