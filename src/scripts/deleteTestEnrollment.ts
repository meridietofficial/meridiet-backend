import 'dotenv/config';
import { query, execute, disconnectDatabase } from '../config/database';

const run = async () => {
  const rows = await query<any>(
    `SELECT id, name, email, phone, payment_status, created_at
     FROM course_enrollments
     ORDER BY created_at DESC
     LIMIT 10`
  );

  console.log('\nRecent course enrollments:');
  console.table(rows.map(r => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    status: r.payment_status,
    created_at: r.created_at,
  })));

  // Delete all enrollments flagged as test (status = pending with no payment)
  // Edit the WHERE clause below if you want to target a specific ID instead
  const TARGET_ID: number | null = 15; // set to a specific ID like 5 to delete only that one

  if (TARGET_ID !== null) {
    await execute(`DELETE FROM course_enrollments WHERE id = ?`, [TARGET_ID]);
    console.log(`\nDeleted enrollment id=${TARGET_ID}`);
  } else {
    console.log('\nNo TARGET_ID set — nothing deleted. Set TARGET_ID in the script to a specific id and re-run.');
  }

  await disconnectDatabase();
};

run().catch(console.error);
