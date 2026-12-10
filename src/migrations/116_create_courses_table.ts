export const up = `
  CREATE TABLE IF NOT EXISTS courses (
    id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title             VARCHAR(200)         NOT NULL,
    slug              VARCHAR(200)         NOT NULL UNIQUE,
    description       TEXT                 NULL,
    type              ENUM('short','long') NOT NULL DEFAULT 'long',
    duration          VARCHAR(100)         NULL,
    language          VARCHAR(100)         NULL,
    eligibility       VARCHAR(100)         NULL,
    fee               DECIMAL(10,2)        NOT NULL,
    original_fee      DECIMAL(10,2)        NULL,
    emi_enabled       TINYINT(1)           NOT NULL DEFAULT 0,
    intro_video_id    VARCHAR(200)         NULL,
    is_active         TINYINT(1)           NOT NULL DEFAULT 1,
    sort_order        INT                  NOT NULL DEFAULT 0,
    created_at        DATETIME             NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME             NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  INSERT INTO courses (title, slug, description, type, duration, language, eligibility, fee, original_fee, emi_enabled, intro_video_id, is_active, sort_order)
  VALUES (
    'MeriDiet Certified Nutritionist Course',
    'certified-nutritionist',
    'Become a certified nutritionist in 3 months. Live + recorded classes, practical case studies, and career support on the MeriDiet platform.',
    'long',
    '3 Months',
    'English',
    '12th Pass',
    14999.00,
    24999.00,
    1,
    'xbnmuBPHofU',
    1,
    0
  );
`;

export const down = `DROP TABLE IF EXISTS courses;`;
