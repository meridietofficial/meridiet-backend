import type { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response';
import {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  toggleCourseActive,
  type CreateCourseData,
  type UpdateCourseData,
} from '../models/Course';

// GET /api/v1/admin/courses
export const adminListCourses = async (_req: Request, res: Response) => {
  try {
    const courses = await getAllCourses();
    return successResponse(res, 200, 'Courses fetched', courses);
  } catch (err) {
    console.error('Admin list courses error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/courses/:id
export const adminGetCourse = async (req: Request, res: Response) => {
  try {
    const course = await getCourseById(Number(req.params.id));
    if (!course) return errorResponse(res, 404, 'Course not found');
    return successResponse(res, 200, 'Course fetched', course);
  } catch (err) {
    console.error('Admin get course error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/courses
export const adminCreateCourse = async (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<CreateCourseData>;

    if (!body.title?.trim()) return errorResponse(res, 400, 'title is required');
    if (body.fee === undefined || isNaN(Number(body.fee))) return errorResponse(res, 400, 'fee is required');
    if (body.type && !['short', 'long'].includes(body.type)) return errorResponse(res, 400, 'type must be short or long');

    const course = await createCourse({
      title:             body.title.trim(),
      slug:              body.slug?.trim() || undefined,
      description: body.description?.trim() || null,
      syllabus:    body.syllabus?.trim() || null,
      type:              body.type ?? 'long',
      duration:          body.duration?.trim() || null,
      language:          body.language?.trim() || null,
      eligibility:       body.eligibility?.trim() || null,
      fee:               Number(body.fee),
      original_fee:      body.original_fee != null ? Number(body.original_fee) : null,
      emi_enabled:       body.emi_enabled ? 1 : 0,
      intro_video_id:    body.intro_video_id?.trim() || null,
      is_active:         body.is_active !== undefined ? (body.is_active ? 1 : 0) : 1,
      sort_order:        body.sort_order !== undefined ? Number(body.sort_order) : 0,
    });

    return successResponse(res, 201, 'Course created', course);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      return errorResponse(res, 409, 'A course with this slug already exists');
    }
    console.error('Admin create course error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:id
export const adminUpdateCourse = async (req: Request, res: Response) => {
  try {
    const id     = Number(req.params.id);
    const exists = await getCourseById(id);
    if (!exists) return errorResponse(res, 404, 'Course not found');

    const body = req.body as Partial<UpdateCourseData>;
    if (body.type && !['short', 'long'].includes(body.type)) return errorResponse(res, 400, 'type must be short or long');

    const data: UpdateCourseData = {};
    if (body.title !== undefined)             data.title             = body.title.trim();
    if (body.slug !== undefined)              data.slug              = body.slug.trim();
    if (body.description !== undefined) data.description = body.description?.trim() || null;
    if (body.syllabus !== undefined)    data.syllabus    = body.syllabus?.trim() || null;
    if (body.type !== undefined)              data.type              = body.type;
    if (body.duration !== undefined)          data.duration          = body.duration?.trim() || null;
    if (body.language !== undefined)          data.language          = body.language?.trim() || null;
    if (body.eligibility !== undefined)       data.eligibility       = body.eligibility?.trim() || null;
    if (body.fee !== undefined)               data.fee               = Number(body.fee);
    if (body.original_fee !== undefined)      data.original_fee      = body.original_fee != null ? Number(body.original_fee) : null;
    if (body.emi_enabled !== undefined)       data.emi_enabled       = body.emi_enabled ? 1 : 0;
    if (body.intro_video_id !== undefined)    data.intro_video_id    = body.intro_video_id?.trim() || null;
    if (body.is_active !== undefined)         data.is_active         = body.is_active ? 1 : 0;
    if (body.sort_order !== undefined)        data.sort_order        = Number(body.sort_order);

    const updated = await updateCourse(id, data);
    return successResponse(res, 200, 'Course updated', updated);
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
      return errorResponse(res, 409, 'A course with this slug already exists');
    }
    console.error('Admin update course error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/courses/:id
export const adminDeleteCourse = async (req: Request, res: Response) => {
  try {
    const id     = Number(req.params.id);
    const exists = await getCourseById(id);
    if (!exists) return errorResponse(res, 404, 'Course not found');

    await deleteCourse(id);
    return successResponse(res, 200, 'Course deleted');
  } catch (err) {
    console.error('Admin delete course error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:id/toggle
export const adminToggleCourse = async (req: Request, res: Response) => {
  try {
    const id     = Number(req.params.id);
    const exists = await getCourseById(id);
    if (!exists) return errorResponse(res, 404, 'Course not found');

    const updated = await toggleCourseActive(id);
    return successResponse(res, 200, `Course ${updated?.is_active ? 'activated' : 'deactivated'}`, updated);
  } catch (err) {
    console.error('Admin toggle course error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
