export const up = `
  CREATE TABLE IF NOT EXISTS franchise_enquiries (
    id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name    VARCHAR(100) NOT NULL,
    phone        VARCHAR(20)  NOT NULL,
    city         VARCHAR(100) NOT NULL,
    space        VARCHAR(50)  NULL,
    timeline     VARCHAR(50)  NULL,
    questions    TEXT         NULL,
    status       ENUM('new','reviewing','contacted','closed') NOT NULL DEFAULT 'new',
    admin_notes  TEXT         NULL,
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_created_at (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export const down = `DROP TABLE IF EXISTS franchise_enquiries;`;
