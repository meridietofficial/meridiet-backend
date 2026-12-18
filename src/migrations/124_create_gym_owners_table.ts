export const up = `
  CREATE TABLE IF NOT EXISTS gym_owners (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT          NOT NULL UNIQUE,
    gym_name      VARCHAR(255) NOT NULL,
    city          VARCHAR(100) NULL,
    state         VARCHAR(100) NULL,
    address       TEXT         NULL,
    pincode       VARCHAR(20)  NULL,
    is_verified   TINYINT(1)   NOT NULL DEFAULT 0,
    plan_credits  DECIMAL(10,2) NOT NULL DEFAULT 0,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_gym_owners_user FOREIGN KEY (user_id) REFERENCES users(id)
  );
`;

export const down = `
  DROP TABLE IF EXISTS gym_owners;
`;
