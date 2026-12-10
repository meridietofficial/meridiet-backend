export const up = `
  ALTER TABLE course_enrollments
    ADD COLUMN course_id INT UNSIGNED NULL AFTER id,
    ADD CONSTRAINT fk_enrollment_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE SET NULL;

  ALTER TABLE course_enquiries
    ADD COLUMN course_id INT UNSIGNED NULL AFTER id,
    ADD CONSTRAINT fk_enquiry_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE SET NULL;
`;

export const down = `
  ALTER TABLE course_enrollments
    DROP FOREIGN KEY fk_enrollment_course,
    DROP COLUMN course_id;

  ALTER TABLE course_enquiries
    DROP FOREIGN KEY fk_enquiry_course,
    DROP COLUMN course_id;
`;
