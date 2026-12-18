import 'dotenv/config';
import { query, disconnectDatabase } from '../config/database';

// Lists all gym owners with their current plan credits.
// Usage:
//   npx ts-node src/scripts/listGymOwners.ts

const run = async () => {
  const rows = await query<{
    id: number;
    gym_name: string;
    plan_credits: number;
    subscription_status: string;
    full_name: string;
    email: string | null;
    phone_number: string | null;
  }>(
    `SELECT g.id, g.gym_name, g.plan_credits, g.subscription_status,
            u.full_name, u.email, u.phone_number
     FROM gym_owners g
     JOIN users u ON g.user_id = u.id
     WHERE u.is_delete = 0
     ORDER BY g.created_at DESC`,
  );

  if (!rows.length) {
    console.log('No gym owners found.');
    await disconnectDatabase();
    return;
  }

  console.log('\n📋  Gym Owners\n');
  console.log('ID'.padEnd(6), 'Name'.padEnd(25), 'Gym'.padEnd(25), 'Credits'.padEnd(10), 'Status');
  console.log('─'.repeat(80));
  for (const r of rows) {
    console.log(
      String(r.id).padEnd(6),
      (r.full_name ?? '').padEnd(25),
      (r.gym_name ?? '').padEnd(25),
      String(r.plan_credits).padEnd(10),
      r.subscription_status,
    );
  }
  console.log();

  await disconnectDatabase();
};

run().catch(async (err) => {
  console.error('❌  Script failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
