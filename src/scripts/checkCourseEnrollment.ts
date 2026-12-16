import 'dotenv/config';
import { execute, disconnectDatabase } from '../config/database';

const run = async () => {
  await execute(
    `UPDATE dietitian_registration_payments
     SET created_at = '2026-12-14 04:19:29'
     WHERE id = 100`,
  );
  console.log('✓ created_at updated to 2026-12-14');
  await disconnectDatabase();
};
run().catch(console.error);
