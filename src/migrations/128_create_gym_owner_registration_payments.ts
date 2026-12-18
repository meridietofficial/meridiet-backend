export const up = `
  CREATE TABLE gym_owner_registration_payments (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    gym_owner_id         INT NOT NULL,
    email                VARCHAR(255) NOT NULL,
    amount               DECIMAL(10,2) NOT NULL,
    razorpay_order_id    VARCHAR(255) NULL,
    razorpay_payment_id  VARCHAR(255) NULL,
    razorpay_signature   VARCHAR(512) NULL,
    status               ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
    payment_verified_at  DATETIME NULL,
    created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_gorpay_gym_owner_id   (gym_owner_id),
    INDEX idx_gorpay_razorpay_order (razorpay_order_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

export const down = `DROP TABLE IF EXISTS gym_owner_registration_payments;`;
