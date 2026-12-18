export const up = `
  CREATE TABLE IF NOT EXISTS gym_owner_credits_transactions (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    gym_owner_id    INT UNSIGNED NOT NULL,
    type            ENUM('credit', 'debit') NOT NULL,
    amount          INT NOT NULL,
    balance_after   INT NOT NULL,
    source          ENUM('recharge', 'admin_credit', 'plan_generation', 'signup_bonus') NOT NULL,
    description     VARCHAR(255) NOT NULL,
    reference_id    VARCHAR(255) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_gym_owner_id (gym_owner_id),
    INDEX idx_created_at (created_at)
  );
`;

export const down = `DROP TABLE IF EXISTS gym_owner_credits_transactions;`;
