export const up = `
  INSERT INTO app_settings (\`key\`, \`value\`, \`description\`)
  VALUES ('gym_owner_registration_fee', '999', 'Annual registration fee for gym owners (INR)')
  ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`), \`description\` = VALUES(\`description\`);
`;

export const down = `DELETE FROM app_settings WHERE \`key\` = 'gym_owner_registration_fee';`;
