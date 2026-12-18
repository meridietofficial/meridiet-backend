export const up = `
  ALTER TABLE diet_plans
    ADD COLUMN gym_owner_id INT NULL AFTER dietitian_id;
`;

export const down = `
  ALTER TABLE diet_plans
    DROP COLUMN gym_owner_id;
`;
