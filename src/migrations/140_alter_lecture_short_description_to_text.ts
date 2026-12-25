export const up = `
  ALTER TABLE course_lectures MODIFY COLUMN short_description TEXT NULL;
`;

export const down = `
  ALTER TABLE course_lectures MODIFY COLUMN short_description VARCHAR(500) NULL;
`;
