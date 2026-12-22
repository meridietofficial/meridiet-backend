export const up = `
  CREATE TABLE IF NOT EXISTS blogs (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    slug            VARCHAR(255)  NOT NULL UNIQUE,
    title           VARCHAR(500)  NOT NULL,
    description     TEXT,
    date            DATE          NOT NULL,
    author          VARCHAR(255)  NOT NULL DEFAULT 'MeriDiet Editorial Team',
    category        VARCHAR(100)  NOT NULL,
    read_time       VARCHAR(50),
    cover_image_url VARCHAR(1000),
    content         JSON          NOT NULL,
    is_published    TINYINT(1)    NOT NULL DEFAULT 1,
    sort_order      INT           NOT NULL DEFAULT 0,
    created_at      TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )
`;

export const down = `DROP TABLE IF EXISTS blogs`;
