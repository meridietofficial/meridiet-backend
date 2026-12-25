import type { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response';
import { getCourseById } from '../models/Course';
import { getSectionById } from '../models/CourseSection';
import {
  getLecturesByCourse,
  getLectureById,
  createLecture,
  updateLecture,
  deleteLecture,
  toggleLectureActive,
  type CreateLectureData,
  type UpdateLectureData,
} from '../models/CourseLecture';
import { uploadBufferToS3 } from '../services/uploadToS3';

const PPT_ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Some OS/browsers report PPTX as zip or binary — extension is authoritative
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
  'application/mspowerpoint',
  'application/x-mspowerpoint',
]);
const PPT_ALLOWED_EXT = new Set(['pdf', 'ppt', 'pptx']);

async function resolvePptUrl(req: Request): Promise<string | null | undefined> {
  if (req.file) {
    const ext = req.file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (!PPT_ALLOWED_EXT.has(ext)) return undefined; // signal: bad extension
    if (!PPT_ALLOWED_MIME.has(req.file.mimetype) && !PPT_ALLOWED_EXT.has(ext)) return undefined;
    const key = `course-ppts/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext || 'pdf'}`;
    return uploadBufferToS3(req.file.buffer, key, req.file.mimetype);
  }
  return null; // no file — caller decides whether to use body.ppt_url
}

// GET /api/v1/admin/courses/:courseId/lectures
export const adminListLectures = async (req: Request, res: Response) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getCourseById(courseId);
    if (!course) return errorResponse(res, 404, 'Course not found');
    const lectures = await getLecturesByCourse(courseId);
    return successResponse(res, 200, 'Lectures fetched', lectures);
  } catch (err) {
    console.error('Admin list lectures error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/courses/:courseId/lectures  (multipart/form-data)
export const adminCreateLecture = async (req: Request, res: Response) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getCourseById(courseId);
    if (!course) return errorResponse(res, 404, 'Course not found');

    const body = req.body as Partial<CreateLectureData>;
    if (!body.title?.trim()) return errorResponse(res, 400, 'title is required');
    if (!body.video_id?.trim()) return errorResponse(res, 400, 'video_id is required');

    const pptUrl = await resolvePptUrl(req);
    if (pptUrl === undefined) return errorResponse(res, 400, 'Only PDF, PPT and PPTX files are allowed');

    const lecture = await createLecture({
      course_id:         courseId,
      title:             body.title.trim(),
      video_id:          body.video_id.trim(),
      ppt_url:           pptUrl ?? body.ppt_url?.trim() ?? null,
      short_description: body.short_description?.trim() || null,
      duration_minutes:  body.duration_minutes != null ? Number(body.duration_minutes) : null,
      sort_order:        body.sort_order !== undefined ? Number(body.sort_order) : 0,
      is_active:         body.is_active !== undefined ? (body.is_active ? 1 : 0) : 1,
    });

    return successResponse(res, 201, 'Lecture created', lecture);
  } catch (err) {
    console.error('Admin create lecture error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/lectures/:id  (multipart/form-data)
export const adminUpdateLecture = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');

    const pptUrl = await resolvePptUrl(req);
    if (pptUrl === undefined) return errorResponse(res, 400, 'Only PDF, PPT and PPTX files are allowed');

    const body = req.body as Partial<UpdateLectureData>;
    const data: UpdateLectureData = {};
    if (body.title !== undefined)             data.title             = body.title.trim();
    if (body.video_id !== undefined)          data.video_id          = body.video_id.trim();
    // File upload takes precedence; fall back to explicit body value
    if (pptUrl !== null)                      data.ppt_url           = pptUrl;
    else if (body.ppt_url !== undefined)      data.ppt_url           = body.ppt_url?.trim() || null;
    if (body.short_description !== undefined) data.short_description = body.short_description?.trim() || null;
    if (body.duration_minutes !== undefined)  data.duration_minutes  = body.duration_minutes != null ? Number(body.duration_minutes) : null;
    if (body.sort_order !== undefined)        data.sort_order        = Number(body.sort_order);
    if (body.is_active !== undefined)         data.is_active         = body.is_active ? 1 : 0;

    const updated = await updateLecture(id, data);
    return successResponse(res, 200, 'Lecture updated', updated);
  } catch (err) {
    console.error('Admin update lecture error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/courses/:courseId/lectures/:id
export const adminDeleteLecture = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');
    await deleteLecture(id);
    return successResponse(res, 200, 'Lecture deleted');
  } catch (err) {
    console.error('Admin delete lecture error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/lectures/:id/toggle
export const adminToggleLecture = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');
    const updated = await toggleLectureActive(id);
    return successResponse(res, 200, `Lecture ${updated?.is_active ? 'activated' : 'deactivated'}`, updated);
  } catch (err) {
    console.error('Admin toggle lecture error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// ── Section-based lecture routes ──────────────────────────────────────────────

// POST /api/v1/admin/courses/:courseId/sections/:sectionId/lectures
export const adminCreateLectureInSection = async (req: Request, res: Response) => {
  try {
    const courseId   = Number(req.params.courseId);
    const sectionId  = Number(req.params.sectionId);

    const course  = await getCourseById(courseId);
    if (!course)  return errorResponse(res, 404, 'Course not found');
    const section = await getSectionById(sectionId);
    if (!section) return errorResponse(res, 404, 'Section not found');
    if (section.course_id !== courseId) return errorResponse(res, 400, 'Section does not belong to this course');

    const body = req.body as Partial<CreateLectureData>;
    if (!body.title?.trim())    return errorResponse(res, 400, 'title is required');
    if (!body.video_id?.trim()) return errorResponse(res, 400, 'video_id is required');

    const pptUrl = await resolvePptUrl(req);
    if (pptUrl === undefined) return errorResponse(res, 400, 'Only PDF, PPT and PPTX files are allowed');

    const lecture = await createLecture({
      course_id:         courseId,
      section_id:        sectionId,
      title:             body.title.trim(),
      video_id:          body.video_id.trim(),
      ppt_url:           pptUrl ?? body.ppt_url?.trim() ?? null,
      short_description: body.short_description?.trim() || null,
      duration_minutes:  body.duration_minutes != null ? Number(body.duration_minutes) : null,
      sort_order:        body.sort_order !== undefined ? Number(body.sort_order) : 0,
      is_active:         body.is_active !== undefined ? (body.is_active ? 1 : 0) : 1,
    });

    return successResponse(res, 201, 'Lecture created', lecture);
  } catch (err) {
    console.error('Admin create lecture in section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/sections/:sectionId/lectures/:id
export const adminUpdateLectureInSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');

    const pptUrl = await resolvePptUrl(req);
    if (pptUrl === undefined) return errorResponse(res, 400, 'Only PDF, PPT and PPTX files are allowed');

    const body = req.body as Partial<UpdateLectureData>;
    const data: UpdateLectureData = {};
    if (body.title !== undefined)             data.title             = body.title.trim();
    if (body.video_id !== undefined)          data.video_id          = body.video_id.trim();
    if (pptUrl !== null)                      data.ppt_url           = pptUrl;
    else if (body.ppt_url !== undefined)      data.ppt_url           = body.ppt_url?.trim() || null;
    if (body.short_description !== undefined) data.short_description = body.short_description?.trim() || null;
    if (body.duration_minutes !== undefined)  data.duration_minutes  = body.duration_minutes != null ? Number(body.duration_minutes) : null;
    if (body.sort_order !== undefined)        data.sort_order        = Number(body.sort_order);
    if (body.is_active !== undefined)         data.is_active         = body.is_active ? 1 : 0;

    const updated = await updateLecture(id, data);
    return successResponse(res, 200, 'Lecture updated', updated);
  } catch (err) {
    console.error('Admin update lecture in section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/courses/:courseId/sections/:sectionId/lectures/:id
export const adminDeleteLectureInSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');
    await deleteLecture(id);
    return successResponse(res, 200, 'Lecture deleted');
  } catch (err) {
    console.error('Admin delete lecture in section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/sections/:sectionId/lectures/:id/toggle
export const adminToggleLectureInSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const exists = await getLectureById(id);
    if (!exists) return errorResponse(res, 404, 'Lecture not found');
    const updated = await toggleLectureActive(id);
    return successResponse(res, 200, `Lecture ${updated?.is_active ? 'activated' : 'deactivated'}`, updated);
  } catch (err) {
    console.error('Admin toggle lecture in section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
