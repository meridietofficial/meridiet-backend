/**
 * Migration: Add notifications system
 *
 * Run once:
 *   node scripts/migrate_notifications.js
 *
 * What it does:
 *   1. Adds expo_push_token column to users table
 *   2. Creates notifications table
 */

require('dotenv').config();
const mysql = require('mysql2/promise');

async function run() {
  const pool = mysql.createPool({
    host:     process.env.DB_HOST,
    port:     Number(process.env.DB_PORT ?? 3306),
    user:     process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl:      process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
  });

  const conn = await pool.getConnection();

  try {
    console.log('Running notification migration...');

    // 1. Add expo_push_token to users (idempotent)
    const [cols] = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'device_tokens'`,
      [process.env.DB_NAME],
    );
    if (cols.length === 0) {
      await conn.query(
        `ALTER TABLE users ADD COLUMN device_tokens VARCHAR(500) NULL DEFAULT NULL`,
      );
      console.log('✅ Added device_tokens to users');
    } else {
      console.log('⏭  device_tokens already exists, skipping');
    }

    // 2. Create notifications table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        user_id     INT NOT NULL,
        title       VARCHAR(255) NOT NULL,
        body        TEXT NOT NULL,
        type        VARCHAR(50)  NOT NULL DEFAULT 'general',
        data        JSON         NULL,
        is_read     TINYINT(1)   NOT NULL DEFAULT 0,
        created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,

        INDEX idx_notif_user_created (user_id, created_at DESC),
        INDEX idx_notif_user_unread  (user_id, is_read),

        CONSTRAINT fk_notif_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ notifications table ready');

    console.log('\nMigration complete.');
  } finally {
    conn.release();
    await pool.end();
  }
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
