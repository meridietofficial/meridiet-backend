export const up = `
  ALTER TABLE diet_plans
    ADD INDEX idx_diet_plans_gym_owner_id (gym_owner_id);
`;

export const down = `
  ALTER TABLE diet_plans
    DROP INDEX idx_diet_plans_gym_owner_id;
`;
