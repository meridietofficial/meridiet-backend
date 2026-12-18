export const up = `ALTER TABLE gym_owners ADD COLUMN logo_url VARCHAR(500) NULL DEFAULT NULL;`;

export const down = `ALTER TABLE gym_owners DROP COLUMN logo_url;`;
