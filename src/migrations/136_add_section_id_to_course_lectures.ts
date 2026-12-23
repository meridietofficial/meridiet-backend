export const up = `
  ALTER TABLE course_lectures
    ADD COLUMN section_id INT UNSIGNED NULL AFTER course_id,
    ADD CONSTRAINT fk_cl_section FOREIGN KEY (section_id) REFERENCES course_sections(id) ON DELETE CASCADE,
    ADD INDEX idx_cl_section (section_id);
`;

export const down = `
  ALTER TABLE course_lectures
    DROP FOREIGN KEY fk_cl_section,
    DROP INDEX idx_cl_section,
    DROP COLUMN section_id;
`;
