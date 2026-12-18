import { query, execute } from '../config/database';

export interface CourseEnrollment {
  id: number;
  course_id: number | null;
  name: string;
  email: string;
  phone: string;
  payment_plan: 'full' | 'emi';
  emi_installments_paid: number;
  coupon_id: number | null;
  coupon_code: string | null;
  original_fee: number | null;
  discount_applied: number;
  amount_paid: number | null;
  course_fee: number;
  payment_status: 'pending' | 'emi_partial' | 'paid' | 'failed';
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  payment_verified_at: Date | null;
  payment_failed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateCourseEnrollmentData {
  course_id?: number | null;
  name: string;
  email: string;
  phone: string;
  payment_plan?: 'full' | 'emi';
  course_fee?: number;
}

export const createCourseEnrollment = async (data: CreateCourseEnrollmentData): Promise<CourseEnrollment | null> => {
  const result = await execute(
    `INSERT INTO course_enrollments (course_id, name, email, phone, payment_plan, course_fee)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.course_id ?? null, data.name, data.email, data.phone, data.payment_plan ?? 'full', data.course_fee ?? null],
  );
  const rows = await query<CourseEnrollment>('SELECT * FROM course_enrollments WHERE id = ? LIMIT 1', [result.insertId]);
  return rows[0] ?? null;
};

export const getCourseEnrollmentById = async (id: number): Promise<CourseEnrollment | null> => {
  const rows = await query<CourseEnrollment>('SELECT * FROM course_enrollments WHERE id = ? LIMIT 1', [id]);
  return rows[0] ?? null;
};

export const updateCourseEnrollmentPayment = async (
  id: number,
  data: {
    payment_status: 'paid' | 'failed' | 'emi_partial';
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    payment_verified_at?: Date;
    payment_failed_at?: Date;
    emi_installments_paid?: number;
  },
): Promise<void> => {
  const fields: string[] = ['payment_status = ?'];
  const values: unknown[] = [data.payment_status];

  if (data.razorpay_order_id !== undefined)     { fields.push('razorpay_order_id = ?');     values.push(data.razorpay_order_id); }
  if (data.razorpay_payment_id !== undefined)   { fields.push('razorpay_payment_id = ?');   values.push(data.razorpay_payment_id); }
  if (data.razorpay_signature !== undefined)    { fields.push('razorpay_signature = ?');    values.push(data.razorpay_signature); }
  if (data.payment_verified_at !== undefined)   { fields.push('payment_verified_at = ?');   values.push(data.payment_verified_at); }
  if (data.payment_failed_at !== undefined)     { fields.push('payment_failed_at = ?');     values.push(data.payment_failed_at); }
  if (data.emi_installments_paid !== undefined) { fields.push('emi_installments_paid = ?'); values.push(data.emi_installments_paid); }

  values.push(id);
  await execute(`UPDATE course_enrollments SET ${fields.join(', ')} WHERE id = ?`, values);
};

// Atomic mark-paid used by webhook — returns false if already paid (idempotent)
export const markCourseEnrollmentPaid = async (
  id: number,
  paymentId: string,
  signature: string,
): Promise<boolean> => {
  const result = await execute(
    `UPDATE course_enrollments
     SET payment_status = 'paid', razorpay_payment_id = ?, razorpay_signature = ?, payment_verified_at = NOW()
     WHERE id = ? AND payment_status NOT IN ('paid')`,
    [paymentId, signature, id],
  );
  return result.affectedRows > 0;
};

export const getAllCourseEnrollments = async (): Promise<CourseEnrollment[]> => {
  return query<CourseEnrollment>('SELECT * FROM course_enrollments ORDER BY created_at DESC');
};
