export const up = `
  CREATE TABLE IF NOT EXISTS course_lectures (
    id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    course_id         INT UNSIGNED NOT NULL,
    title             VARCHAR(200) NOT NULL,
    video_id          VARCHAR(200) NOT NULL,
    short_description VARCHAR(500) NULL,
    duration_minutes  SMALLINT UNSIGNED NULL,
    sort_order        INT NOT NULL DEFAULT 0,
    is_active         TINYINT(1) NOT NULL DEFAULT 1,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_cl_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_cl_course (course_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`;

export const down = `DROP TABLE IF EXISTS course_lectures`;
