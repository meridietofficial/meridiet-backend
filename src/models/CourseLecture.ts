import { query, execute } from '../config/database';

export interface CourseLecture {
  id: number;
  course_id: number;
  section_id: number | null;
  title: string;
  video_id: string;
  ppt_url: string | null;
  short_description: string | null;
  duration_minutes: number | null;
  sort_order: number;
  is_active: 0 | 1;
  created_at: Date;
  updated_at: Date;
}

export interface CreateLectureData {
  course_id: number;
  section_id?: number | null;
  title: string;
  video_id: string;
  ppt_url?: string | null;
  short_description?: string | null;
  duration_minutes?: number | null;
  sort_order?: number;
  is_active?: 0 | 1;
}

export interface UpdateLectureData {
  section_id?: number | null;
  title?: string;
  video_id?: string;
  ppt_url?: string | null;
  short_description?: string | null;
  duration_minutes?: number | null;
  sort_order?: number;
  is_active?: 0 | 1;
}

export const getLecturesByCourse = async (courseId: number): Promise<CourseLecture[]> =>
  query<CourseLecture>(
    'SELECT * FROM course_lectures WHERE course_id = ? ORDER BY sort_order ASC, id ASC',
    [courseId],
  );

export const getLectureById = async (id: number): Promise<CourseLecture | null> => {
  const rows = await query<CourseLecture>('SELECT * FROM course_lectures WHERE id = ? LIMIT 1', [id]);
  return rows[0] ?? null;
};

export const createLecture = async (data: CreateLectureData): Promise<CourseLecture | null> => {
  const result = await execute(
    `INSERT INTO course_lectures (course_id, section_id, title, video_id, ppt_url, short_description, duration_minutes, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.course_id,
      data.section_id ?? null,
      data.title,
      data.video_id,
      data.ppt_url ?? null,
      data.short_description ?? null,
      data.duration_minutes ?? null,
      data.sort_order ?? 0,
      data.is_active ?? 1,
    ],
  );
  return getLectureById(result.insertId);
};

export const updateLecture = async (id: number, data: UpdateLectureData): Promise<CourseLecture | null> => {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.section_id !== undefined)        { fields.push('section_id = ?');        values.push(data.section_id); }
  if (data.title !== undefined)             { fields.push('title = ?');             values.push(data.title); }
  if (data.video_id !== undefined)          { fields.push('video_id = ?');          values.push(data.video_id); }
  if (data.ppt_url !== undefined)           { fields.push('ppt_url = ?');           values.push(data.ppt_url); }
  if (data.short_description !== undefined) { fields.push('short_description = ?'); values.push(data.short_description); }
  if (data.duration_minutes !== undefined)  { fields.push('duration_minutes = ?');  values.push(data.duration_minutes); }
  if (data.sort_order !== undefined)        { fields.push('sort_order = ?');        values.push(data.sort_order); }
  if (data.is_active !== undefined)         { fields.push('is_active = ?');         values.push(data.is_active); }

  if (!fields.length) return getLectureById(id);

  values.push(id);
  await execute(`UPDATE course_lectures SET ${fields.join(', ')} WHERE id = ?`, values);
  return getLectureById(id);
};

export const deleteLecture = async (id: number): Promise<void> => {
  await execute('DELETE FROM course_lectures WHERE id = ?', [id]);
};

export const toggleLectureActive = async (id: number): Promise<CourseLecture | null> => {
  await execute('UPDATE course_lectures SET is_active = 1 - is_active WHERE id = ?', [id]);
  return getLectureById(id);
};
