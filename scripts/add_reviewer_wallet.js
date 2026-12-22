const mysql = require('mysql2/promise');

async function addWallet() {
  const conn = await mysql.createConnection({
    host: 'meridiet.c56o4y6eklp9.ap-south-1.rds.amazonaws.com',
    user: 'admin',
    password: 'XD9fA9uT0BJGWIZYc9CP',
    database: 'meridiet'
  });

  const [users] = await conn.execute('SELECT id FROM users WHERE email = ?', ['reviewer@yopmail.com']);
  if (!users.length) { console.log('User not found'); await conn.end(); return; }
  const userId = users[0].id;
  console.log('User ID:', userId);

  const [users2] = await conn.execute('SELECT wallet_balance FROM users WHERE id = ?', [userId]);
  const prev = users2[0].wallet_balance;
  await conn.execute('UPDATE users SET wallet_balance = wallet_balance + 2000 WHERE id = ?', [userId]);
  console.log('Previous balance: ₹' + prev + ' → New balance: ₹' + (parseFloat(prev) + 2000));

  await conn.end();
}

addWallet().catch(console.error);
