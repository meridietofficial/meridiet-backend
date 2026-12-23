import { query, execute } from '../config/database';

export interface CourseSection {
  id: number;
  course_id: number;
  title: string;
  sort_order: number;
  is_active: 0 | 1;
  created_at: Date;
  updated_at: Date;
}

export interface CreateSectionData {
  course_id: number;
  title: string;
  sort_order?: number;
  is_active?: 0 | 1;
}

export interface UpdateSectionData {
  title?: string;
  sort_order?: number;
  is_active?: 0 | 1;
}

export const getSectionsByCourse = async (courseId: number): Promise<CourseSection[]> =>
  query<CourseSection>(
    'SELECT * FROM course_sections WHERE course_id = ? ORDER BY sort_order ASC, id ASC',
    [courseId],
  );

export const getSectionById = async (id: number): Promise<CourseSection | null> => {
  const rows = await query<CourseSection>('SELECT * FROM course_sections WHERE id = ? LIMIT 1', [id]);
  return rows[0] ?? null;
};

export const createSection = async (data: CreateSectionData): Promise<CourseSection | null> => {
  const result = await execute(
    `INSERT INTO course_sections (course_id, title, sort_order, is_active) VALUES (?, ?, ?, ?)`,
    [data.course_id, data.title, data.sort_order ?? 0, data.is_active ?? 1],
  );
  return getSectionById(result.insertId);
};

export const updateSection = async (id: number, data: UpdateSectionData): Promise<CourseSection | null> => {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.title !== undefined)      { fields.push('title = ?');      values.push(data.title); }
  if (data.sort_order !== undefined) { fields.push('sort_order = ?'); values.push(data.sort_order); }
  if (data.is_active !== undefined)  { fields.push('is_active = ?');  values.push(data.is_active); }

  if (!fields.length) return getSectionById(id);

  values.push(id);
  await execute(`UPDATE course_sections SET ${fields.join(', ')} WHERE id = ?`, values);
  return getSectionById(id);
};

export const deleteSection = async (id: number): Promise<void> => {
  await execute('DELETE FROM course_sections WHERE id = ?', [id]);
};

export const toggleSectionActive = async (id: number): Promise<CourseSection | null> => {
  await execute('UPDATE course_sections SET is_active = 1 - is_active WHERE id = ?', [id]);
  return getSectionById(id);
};
