import 'dotenv/config';
import { query, execute, disconnectDatabase } from '../config/database';

// Creates or updates a course enrollment for a user who paid via QR (offline/UPI)
// rather than through the Razorpay website flow.
//
// If an enrollment already exists for the ORDER_ID it marks it paid.
// If no enrollment exists it inserts a new one and marks it paid.
//
// Usage:
//   ORDER_ID=order_UB07bKlcLYbM3r \
//   NAME="Vidhi Nirav Bhai kothari" \
//   EMAIL=kotharividhi9@gmail.com \
//   PHONE=9429942255 \
//   AMOUNT=999 \
//   npx ts-node src/scripts/fixQrCoursePayment.ts

const ORDER_ID   = process.env.ORDER_ID   ?? '';
const NAME       = process.env.NAME       ?? '';
const EMAIL      = process.env.EMAIL      ?? '';
const PHONE      = process.env.PHONE      ?? '';
const AMOUNT     = Number(process.env.AMOUNT ?? '0');
const PAYMENT_ID = 'manual_admin_completion';

const run = async () => {
  if (!ORDER_ID || !NAME || !EMAIL || !PHONE || !AMOUNT) {
    console.error('All env vars required: ORDER_ID, NAME, EMAIL, PHONE, AMOUNT');
    process.exit(1);
  }

  console.log(`\nLooking up course enrollment for razorpay_order_id: ${ORDER_ID}\n`);

  const rows = await query<{
    id: number;
    name: string;
    email: string;
    phone: string;
    course_fee: number;
    amount_paid: number | null;
    payment_status: string;
    razorpay_order_id: string | null;
    razorpay_payment_id: string | null;
  }>(`
    SELECT id, name, email, phone, course_fee, amount_paid, payment_status,
           razorpay_order_id, razorpay_payment_id
    FROM course_enrollments
    WHERE razorpay_order_id = ?
    LIMIT 1
  `, [ORDER_ID]);

  let enrollmentId: number;

  if (rows.length > 0) {
    const e = rows[0];
    console.log('Found existing enrollment:');
    console.log(e);

    if (e.payment_status === 'paid') {
      console.log('\nEnrollment is already marked as paid. Nothing to do.');
      await disconnectDatabase();
      return;
    }

    console.log(`\nUpdating enrollment ID=${e.id} (${e.name}) → paid...`);
    const result = await execute(
      `UPDATE course_enrollments
       SET razorpay_payment_id = ?,
           payment_status      = 'paid',
           payment_verified_at = NOW()
       WHERE id = ?`,
      [PAYMENT_ID, e.id],
    );
    if (result.affectedRows === 0) {
      console.error('Update affected 0 rows. Something went wrong.');
      process.exit(1);
    }
    enrollmentId = e.id;
  } else {
    // Fetch course_id for the main course (certified-nutritionist)
    const courses = await query<{ id: number; fee: number }>(
      `SELECT id, fee FROM courses WHERE slug = 'certified-nutritionist' LIMIT 1`,
    );
    const courseId = courses[0]?.id ?? null;

    console.log('No existing enrollment found. Creating new paid enrollment...');
    const ins = await execute(
      `INSERT INTO course_enrollments
         (course_id, name, email, phone, payment_plan, course_fee, amount_paid,
          razorpay_order_id, razorpay_payment_id, payment_status, payment_verified_at)
       VALUES (?, ?, ?, ?, 'full', ?, ?, ?, ?, 'paid', NOW())`,
      [courseId, NAME, EMAIL, PHONE, AMOUNT, AMOUNT, ORDER_ID, PAYMENT_ID],
    );
    enrollmentId = ins.insertId;
    console.log(`Created enrollment ID=${enrollmentId}`);
  }

  console.log(`\n✅ Done! Enrollment ${enrollmentId} (${NAME})`);
  console.log(`   payment_status      → paid`);
  console.log(`   payment_verified_at → NOW()`);
  console.log(`   razorpay_payment_id → ${PAYMENT_ID}`);
  console.log(`   razorpay_order_id   → ${ORDER_ID}`);
  console.log(`   amount_paid         → ₹${AMOUNT}\n`);

  await disconnectDatabase();
};

run().catch((err) => {
  console.error('Script error:', err);
  process.exit(1);
});
