import type { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response';
import { getCourseById } from '../models/Course';
import {
  getSectionsByCourse,
  getSectionById,
  createSection,
  updateSection,
  deleteSection,
  toggleSectionActive,
} from '../models/CourseSection';
import { getLecturesByCourse } from '../models/CourseLecture';
import type { CourseLecture } from '../models/CourseLecture';

// GET /api/v1/admin/courses/:courseId/content
// Returns all sections with their lectures embedded, plus any unsectioned lectures
export const adminGetCourseContent = async (req: Request, res: Response) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getCourseById(courseId);
    if (!course) return errorResponse(res, 404, 'Course not found');

    const [sections, allLectures] = await Promise.all([
      getSectionsByCourse(courseId),
      getLecturesByCourse(courseId),
    ]);

    const lectureMap: Record<number, CourseLecture[]> = {};
    const unsectioned: CourseLecture[] = [];

    for (const lec of allLectures) {
      if (lec.section_id) {
        if (!lectureMap[lec.section_id]) lectureMap[lec.section_id] = [];
        lectureMap[lec.section_id].push(lec);
      } else {
        unsectioned.push(lec);
      }
    }

    const result = sections.map((s) => ({ ...s, lectures: lectureMap[s.id] ?? [] }));

    return successResponse(res, 200, 'Course content fetched', { sections: result, unsectioned });
  } catch (err) {
    console.error('Admin get course content error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/courses/:courseId/sections
export const adminListSections = async (req: Request, res: Response) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getCourseById(courseId);
    if (!course) return errorResponse(res, 404, 'Course not found');
    const sections = await getSectionsByCourse(courseId);
    return successResponse(res, 200, 'Sections fetched', sections);
  } catch (err) {
    console.error('Admin list sections error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// POST /api/v1/admin/courses/:courseId/sections
export const adminCreateSection = async (req: Request, res: Response) => {
  try {
    const courseId = Number(req.params.courseId);
    const course = await getCourseById(courseId);
    if (!course) return errorResponse(res, 404, 'Course not found');

    const body = req.body as { title?: string; sort_order?: number; is_active?: number };
    if (!body.title?.trim()) return errorResponse(res, 400, 'title is required');

    const section = await createSection({
      course_id:  courseId,
      title:      body.title.trim(),
      sort_order: body.sort_order !== undefined ? Number(body.sort_order) : 0,
      is_active:  body.is_active !== undefined ? (body.is_active ? 1 : 0) : 1,
    });

    return successResponse(res, 201, 'Section created', section);
  } catch (err) {
    console.error('Admin create section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/sections/:sectionId
export const adminUpdateSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.sectionId);
    const exists = await getSectionById(id);
    if (!exists) return errorResponse(res, 404, 'Section not found');

    const body = req.body as { title?: string; sort_order?: number; is_active?: number };
    const data: { title?: string; sort_order?: number; is_active?: 0 | 1 } = {};
    if (body.title !== undefined)      data.title      = body.title.trim();
    if (body.sort_order !== undefined) data.sort_order = Number(body.sort_order);
    if (body.is_active !== undefined)  data.is_active  = body.is_active ? 1 : 0;

    const updated = await updateSection(id, data);
    return successResponse(res, 200, 'Section updated', updated);
  } catch (err) {
    console.error('Admin update section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// DELETE /api/v1/admin/courses/:courseId/sections/:sectionId
export const adminDeleteSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.sectionId);
    const exists = await getSectionById(id);
    if (!exists) return errorResponse(res, 404, 'Section not found');
    await deleteSection(id);
    return successResponse(res, 200, 'Section deleted');
  } catch (err) {
    console.error('Admin delete section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/courses/:courseId/sections/:sectionId/toggle
export const adminToggleSection = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.sectionId);
    const exists = await getSectionById(id);
    if (!exists) return errorResponse(res, 404, 'Section not found');
    const updated = await toggleSectionActive(id);
    return successResponse(res, 200, `Section ${updated?.is_active ? 'activated' : 'deactivated'}`, updated);
  } catch (err) {
    console.error('Admin toggle section error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
