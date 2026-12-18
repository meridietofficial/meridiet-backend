import 'dotenv/config';
import { query, withTransaction, disconnectDatabase } from '../config/database';

const ORDER_ID = 'order_UD4q8j6fHoGfc3';

const run = async () => {
  const rows = await query<any>(
    'SELECT * FROM gym_owner_registration_payments WHERE razorpay_order_id = ? LIMIT 1',
    [ORDER_ID],
  );
  if (!rows[0]) { console.log('Registration payment not found — nothing to do.'); return; }

  const reg = rows[0];
  console.log('Found registration payment:', reg);

  const ownerRows = await query<any>(
    'SELECT id, is_verified, subscription_status, subscription_starts_at, subscription_ends_at FROM gym_owners WHERE id = ? LIMIT 1',
    [reg.gym_owner_id],
  );
  console.log('Gym owner before:', ownerRows[0]);

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE gym_owners
       SET is_verified = 0,
           subscription_status = 'unpaid',
           subscription_starts_at = NULL,
           subscription_ends_at = NULL
       WHERE id = ?`,
      [reg.gym_owner_id],
    );
    await conn.execute(
      'DELETE FROM gym_owner_registration_payments WHERE id = ?',
      [reg.id],
    );
  });

  const after = await query<any>(
    'SELECT id, is_verified, subscription_status, subscription_starts_at, subscription_ends_at FROM gym_owners WHERE id = ? LIMIT 1',
    [reg.gym_owner_id],
  );
  console.log('Gym owner after:', after[0]);
  console.log(`Done — registration payment ${reg.id} deleted, gym owner subscription reset to unpaid.`);
};

run().finally(() => disconnectDatabase());
