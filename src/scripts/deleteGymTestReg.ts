import 'dotenv/config';
import { query, withTransaction, disconnectDatabase } from '../config/database';

const ORDER_ID = 'order_UEzYpc1exmHZts';

const run = async () => {
  const rows = await query<any>(
    'SELECT * FROM gym_owner_registration_payments WHERE razorpay_order_id = ? LIMIT 1',
    [ORDER_ID],
  );
  if (!rows[0]) { console.log('Registration payment not found — nothing to do.'); return; }

  const reg = rows[0];
  console.log('Found registration payment:', JSON.stringify(reg, null, 2));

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

  console.log(`Done — registration payment id=${reg.id} deleted, gym owner id=${reg.gym_owner_id} subscription reset to unpaid.`);
};

run().finally(() => disconnectDatabase());
