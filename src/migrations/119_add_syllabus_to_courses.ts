export const up = `
  ALTER TABLE courses
    ADD COLUMN syllabus LONGTEXT NULL AFTER description;
`;

export const down = `
  ALTER TABLE courses
    DROP COLUMN syllabus;
`;
