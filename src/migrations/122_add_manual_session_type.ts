export const up = `
  ALTER TABLE appointments
    MODIFY COLUMN session_type ENUM('video_call', 'in_person', 'manual')
      NOT NULL DEFAULT 'video_call';

  UPDATE appointments
     SET session_type = 'manual'
   WHERE appointment_source = 'dietitian'
     AND session_type = 'in_person';
`;

export const down = `
  UPDATE appointments SET session_type = 'in_person' WHERE session_type = 'manual';

  ALTER TABLE appointments
    MODIFY COLUMN session_type ENUM('video_call', 'in_person')
      NOT NULL DEFAULT 'video_call';
`;
