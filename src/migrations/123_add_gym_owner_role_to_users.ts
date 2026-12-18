export const up = `
  ALTER TABLE users
    MODIFY COLUMN role ENUM('user', 'dietitian', 'admin', 'gym_owner')
      NOT NULL DEFAULT 'user';
`;

export const down = `
  UPDATE users SET role = 'user' WHERE role = 'gym_owner';

  ALTER TABLE users
    MODIFY COLUMN role ENUM('user', 'dietitian', 'admin')
      NOT NULL DEFAULT 'user';
`;
