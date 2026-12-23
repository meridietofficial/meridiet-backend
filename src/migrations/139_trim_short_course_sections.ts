// Short courses only need 1 section for now — remove sections 2-6 that were seeded.
// Only deletes sections with no lectures so no data is lost.

export const up = `
  DELETE cs FROM course_sections cs
  INNER JOIN courses c ON cs.course_id = c.id
  WHERE c.type = 'short'
    AND cs.sort_order > 1
    AND NOT EXISTS (SELECT 1 FROM course_lectures cl WHERE cl.section_id = cs.id LIMIT 1);
`;

export const down = `
  INSERT INTO course_sections (course_id, title, sort_order, is_active)
  SELECT c.id, s.title, s.sort_order, 1
  FROM courses c
  JOIN (
    SELECT 'Core Nutrition Concepts'       AS title, 2 AS sort_order
    UNION ALL SELECT 'Diet Planning Fundamentals',   3
    UNION ALL SELECT 'Practical Case Studies',       4
    UNION ALL SELECT 'Lifestyle & Wellness',         5
    UNION ALL SELECT 'Assessment & Certification',   6
  ) s
  WHERE c.type = 'short';
`;
