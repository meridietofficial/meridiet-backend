import 'dotenv/config';
import { query, execute, disconnectDatabase } from '../config/database';

// Credits plan credits to a gym owner and logs the transaction.
// Usage:
//   GYM_OWNER_ID=1 AMOUNT=500 npx ts-node src/scripts/creditGymOwner.ts
//   GYM_OWNER_ID=1 AMOUNT=500 NOTE="Welcome bonus" npx ts-node src/scripts/creditGymOwner.ts

const GYM_OWNER_ID = Number(process.env.GYM_OWNER_ID);
const AMOUNT       = Number(process.env.AMOUNT ?? 500);
const NOTE         = process.env.NOTE ?? `Admin credited ₹${AMOUNT} plan credits`;

const run = async () => {
  if (!GYM_OWNER_ID || isNaN(GYM_OWNER_ID)) {
    console.error('❌  Set GYM_OWNER_ID env var. Example:\n   GYM_OWNER_ID=1 AMOUNT=500 npx ts-node src/scripts/creditGymOwner.ts');
    process.exit(1);
  }
  if (!AMOUNT || AMOUNT <= 0 || isNaN(AMOUNT)) {
    console.error('❌  AMOUNT must be a positive number');
    process.exit(1);
  }

  console.log(`\n📋  Looking up gym owner #${GYM_OWNER_ID}…\n`);

  const rows = await query<{
    id: number;
    gym_name: string;
    plan_credits: number;
    full_name: string;
    email: string | null;
  }>(
    `SELECT g.id, g.gym_name, g.plan_credits, u.full_name, u.email
     FROM gym_owners g
     JOIN users u ON g.user_id = u.id
     WHERE g.id = ? AND u.is_delete = 0
     LIMIT 1`,
    [GYM_OWNER_ID],
  );

  if (!rows[0]) {
    console.error(`❌  Gym owner #${GYM_OWNER_ID} not found`);
    await disconnectDatabase();
    process.exit(1);
  }

  const owner = rows[0];
  const newBalance = Number(owner.plan_credits) + AMOUNT;

  console.log(`👤  ${owner.full_name} (${owner.email ?? 'no email'})`);
  console.log(`🏋️  Gym: ${owner.gym_name}`);
  console.log(`💰  Current credits: ₹${owner.plan_credits}`);
  console.log(`➕  Crediting:       ₹${AMOUNT}`);
  console.log(`✅  New balance:     ₹${newBalance}\n`);

  await execute(
    'UPDATE gym_owners SET plan_credits = plan_credits + ? WHERE id = ?',
    [AMOUNT, GYM_OWNER_ID],
  );

  await execute(
    `INSERT INTO gym_owner_credits_transactions
       (gym_owner_id, type, amount, balance_after, source, description, reference_id)
     VALUES (?, 'credit', ?, ?, 'admin_credit', ?, 'admin_script')`,
    [GYM_OWNER_ID, AMOUNT, newBalance, NOTE],
  );

  console.log(`🎉  Done! ₹${AMOUNT} credited to ${owner.full_name}'s account.\n`);

  await disconnectDatabase();
};

run().catch(async (err) => {
  console.error('❌  Script failed:', err);
  await disconnectDatabase();
  process.exit(1);
});
