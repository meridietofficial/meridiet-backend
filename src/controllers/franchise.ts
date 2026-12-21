import type { Request, Response } from 'express';
import {
  createFranchiseEnquiry,
  listFranchiseEnquiries,
  getFranchiseEnquiry,
  updateFranchiseEnquiryStatus,
} from '../models/FranchiseEnquiry';
import { successResponse, errorResponse } from '../utils/response';
import { sendEmail } from '../services/email';
import { franchiseEnquiryAdminEmail } from '../services/emails/franchiseEnquiryEmail';

const ADMIN_EMAIL = 'meridietofficial@gmail.com';

const PHONE_RE = /^(?:\+?91)?[6-9]\d{9}$/;

// POST /api/v1/franchise/enquiry  — public
export const submitFranchiseEnquiry = async (req: Request, res: Response) => {
  try {
    const { full_name, phone, city, space, timeline, questions } = req.body as Record<string, string>;

    if (!full_name?.trim()) return errorResponse(res, 400, 'full_name is required');
    if (!phone?.trim())     return errorResponse(res, 400, 'phone is required');
    if (!city?.trim())      return errorResponse(res, 400, 'city is required');

    const cleanPhone = phone.trim().replace(/[\s()-]/g, '');
    if (!PHONE_RE.test(cleanPhone)) return errorResponse(res, 400, 'Enter a valid Indian mobile number');

    const saved = await createFranchiseEnquiry({
      full_name: full_name.trim(),
      phone: cleanPhone,
      city: city.trim(),
      space: space?.trim() || null,
      timeline: timeline?.trim() || null,
      questions: questions?.trim() || null,
    });

    if (!saved) return errorResponse(res, 500, 'Failed to submit enquiry');

    // Send notification email to admin (non-blocking)
    const { subject, html, text } = franchiseEnquiryAdminEmail({
      id: saved.id,
      full_name: saved.full_name,
      phone: saved.phone,
      city: saved.city,
      space: saved.space,
      timeline: saved.timeline,
      questions: saved.questions,
      submitted_at: saved.created_at,
    });
    sendEmail({ to: ADMIN_EMAIL, subject, html, text }).catch((err) =>
      console.error('Franchise enquiry email failed:', err),
    );

    return successResponse(res, 201, 'Franchise enquiry submitted successfully', { id: saved.id });
  } catch (err) {
    console.error('Submit franchise enquiry error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/franchise-enquiries  — admin only
export const adminListFranchiseEnquiries = async (req: Request, res: Response) => {
  try {
    const page   = Math.max(1, parseInt(String(req.query.page  ?? '1'), 10));
    const limit  = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '20'), 10)));
    const status = String(req.query.status ?? '');
    const search = String(req.query.search ?? '').trim();

    const { total, rows } = await listFranchiseEnquiries({ page, limit, status, search });

    return successResponse(res, 200, 'OK', {
      enquiries: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error('Admin list franchise enquiries error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// GET /api/v1/admin/franchise-enquiries/:id  — admin only
export const adminGetFranchiseEnquiry = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return errorResponse(res, 400, 'Invalid id');

    const enquiry = await getFranchiseEnquiry(id);
    if (!enquiry) return errorResponse(res, 404, 'Enquiry not found');

    return successResponse(res, 200, 'OK', { enquiry });
  } catch (err) {
    console.error('Admin get franchise enquiry error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};

// PATCH /api/v1/admin/franchise-enquiries/:id/status  — admin only
export const adminUpdateFranchiseEnquiryStatus = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return errorResponse(res, 400, 'Invalid id');

    const { status, admin_notes } = req.body as { status?: string; admin_notes?: string };
    const VALID = ['new', 'reviewing', 'contacted', 'closed'] as const;
    if (!status || !VALID.includes(status as (typeof VALID)[number])) {
      return errorResponse(res, 400, `status must be one of: ${VALID.join(', ')}`);
    }

    const updated = await updateFranchiseEnquiryStatus(
      id,
      status as (typeof VALID)[number],
      admin_notes,
    );
    if (!updated) return errorResponse(res, 404, 'Enquiry not found');

    return successResponse(res, 200, 'Status updated', { enquiry: updated });
  } catch (err) {
    console.error('Admin update franchise enquiry status error:', err);
    return errorResponse(res, 500, 'Something went wrong');
  }
};
