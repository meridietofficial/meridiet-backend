export const up = `
  ALTER TABLE course_lectures
    ADD COLUMN ppt_url VARCHAR(500) NULL AFTER video_id;
`;

export const down = `
  ALTER TABLE course_lectures
    DROP COLUMN ppt_url;
`;
