import { query, execute } from '../config/database';

export interface Course {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  syllabus: string | null;
  type: 'short' | 'long';
  duration: string | null;
  language: string | null;
  eligibility: string | null;
  fee: number;
  original_fee: number | null;
  emi_enabled: 0 | 1;
  intro_video_id: string | null;
  is_active: 0 | 1;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateCourseData {
  title: string;
  slug?: string;
  description?: string | null;
  syllabus?: string | null;
  type?: 'short' | 'long';
  duration?: string | null;
  language?: string | null;
  eligibility?: string | null;
  fee: number;
  original_fee?: number | null;
  emi_enabled?: 0 | 1;
  intro_video_id?: string | null;
  is_active?: 0 | 1;
  sort_order?: number;
}

export interface UpdateCourseData extends Partial<CreateCourseData> {}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export const getAllCourses = async (activeOnly = false): Promise<Course[]> => {
  const where = activeOnly ? 'WHERE is_active = 1' : '';
  return query<Course>(`SELECT * FROM courses ${where} ORDER BY sort_order ASC, id ASC`);
};

export const getCourseById = async (id: number): Promise<Course | null> => {
  const rows = await query<Course>('SELECT * FROM courses WHERE id = ? LIMIT 1', [id]);
  return rows[0] ?? null;
};

export const getCourseBySlug = async (slug: string): Promise<Course | null> => {
  const rows = await query<Course>('SELECT * FROM courses WHERE slug = ? LIMIT 1', [slug]);
  return rows[0] ?? null;
};

export const createCourse = async (data: CreateCourseData): Promise<Course | null> => {
  const slug = data.slug?.trim() || generateSlug(data.title);
  const result = await execute(
    `INSERT INTO courses (title, slug, description, syllabus, type, duration, language, eligibility, fee, original_fee, emi_enabled, intro_video_id, is_active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.title,
      slug,
      data.description ?? null,
      data.syllabus ?? null,
      data.type ?? 'long',
      data.duration ?? null,
      data.language ?? null,
      data.eligibility ?? null,
      data.fee,
      data.original_fee ?? null,
      data.emi_enabled ?? 0,
      data.intro_video_id ?? null,
      data.is_active ?? 1,
      data.sort_order ?? 0,
    ],
  );
  return getCourseById(result.insertId);
};

export const updateCourse = async (id: number, data: UpdateCourseData): Promise<Course | null> => {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.title !== undefined)             { fields.push('title = ?');             values.push(data.title); }
  if (data.slug !== undefined)              { fields.push('slug = ?');              values.push(data.slug); }
  if (data.description !== undefined) { fields.push('description = ?'); values.push(data.description); }
  if (data.syllabus !== undefined)    { fields.push('syllabus = ?');    values.push(data.syllabus); }
  if (data.type !== undefined)              { fields.push('type = ?');              values.push(data.type); }
  if (data.duration !== undefined)          { fields.push('duration = ?');          values.push(data.duration); }
  if (data.language !== undefined)          { fields.push('language = ?');          values.push(data.language); }
  if (data.eligibility !== undefined)       { fields.push('eligibility = ?');       values.push(data.eligibility); }
  if (data.fee !== undefined)               { fields.push('fee = ?');               values.push(data.fee); }
  if (data.original_fee !== undefined)      { fields.push('original_fee = ?');      values.push(data.original_fee); }
  if (data.emi_enabled !== undefined)       { fields.push('emi_enabled = ?');       values.push(data.emi_enabled); }
  if (data.intro_video_id !== undefined)    { fields.push('intro_video_id = ?');    values.push(data.intro_video_id); }
  if (data.is_active !== undefined)         { fields.push('is_active = ?');         values.push(data.is_active); }
  if (data.sort_order !== undefined)        { fields.push('sort_order = ?');        values.push(data.sort_order); }

  if (!fields.length) return getCourseById(id);

  values.push(id);
  await execute(`UPDATE courses SET ${fields.join(', ')} WHERE id = ?`, values);
  return getCourseById(id);
};

export const deleteCourse = async (id: number): Promise<void> => {
  await execute('DELETE FROM courses WHERE id = ?', [id]);
};

export const toggleCourseActive = async (id: number): Promise<Course | null> => {
  await execute('UPDATE courses SET is_active = 1 - is_active WHERE id = ?', [id]);
  return getCourseById(id);
};
