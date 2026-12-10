export const up = `
  ALTER TABLE dietitians
    ADD COLUMN clinic_address VARCHAR(500)   NULL AFTER city,
    ADD COLUMN clinic_pincode VARCHAR(6)     NULL AFTER clinic_address,
    ADD COLUMN clinic_lat     DECIMAL(10,7)  NULL AFTER clinic_pincode,
    ADD COLUMN clinic_lng     DECIMAL(10,7)  NULL AFTER clinic_lat
`;

export const down = `
  ALTER TABLE dietitians
    DROP COLUMN clinic_lng,
    DROP COLUMN clinic_lat,
    DROP COLUMN clinic_pincode,
    DROP COLUMN clinic_address
`;
