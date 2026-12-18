export const up = `
  ALTER TABLE gym_owners
    ADD COLUMN subscription_status    ENUM('unpaid','active','expired') NOT NULL DEFAULT 'unpaid' AFTER is_verified,
    ADD COLUMN subscription_starts_at DATETIME NULL AFTER subscription_status,
    ADD COLUMN subscription_ends_at   DATETIME NULL AFTER subscription_starts_at;
`;

export const down = `
  ALTER TABLE gym_owners
    DROP COLUMN subscription_ends_at,
    DROP COLUMN subscription_starts_at,
    DROP COLUMN subscription_status;
`;
