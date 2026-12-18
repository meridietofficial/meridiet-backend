export const up = `
  CREATE TABLE IF NOT EXISTS gym_owner_credits_purchases (
    id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    gym_owner_id     INT UNSIGNED NOT NULL,
    amount           INT NOT NULL,
    credits_added    INT NOT NULL,
    status           ENUM('pending', 'paid', 'failed') NOT NULL DEFAULT 'pending',
    razorpay_order_id   VARCHAR(255) NOT NULL,
    razorpay_payment_id VARCHAR(255) NULL,
    razorpay_signature  TEXT NULL,
    created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_gym_owner_id (gym_owner_id),
    INDEX idx_order_id (razorpay_order_id)
  );
`;

export const down = `DROP TABLE IF EXISTS gym_owner_credits_purchases;`;
