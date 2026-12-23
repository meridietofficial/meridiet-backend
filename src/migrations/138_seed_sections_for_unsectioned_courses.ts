// Adds default sections for every course that currently has none.
// Long courses get 12 modules; short courses get 6 modules.
// Safe to re-run — skips any course that already has at least one section.

export const up = `
  -- ── Long courses ─────────────────────────────────────────────────────────────
  INSERT INTO course_sections (course_id, title, sort_order, is_active)
  SELECT c.id, s.title, s.sort_order, 1
  FROM courses c
  JOIN (
    SELECT 'Introduction to Nutrition & Dietetics'      AS title, 1  AS sort_order
    UNION ALL SELECT 'Macronutrients — Carbs, Proteins & Fats',       2
    UNION ALL SELECT 'Micronutrients — Vitamins & Minerals',          3
    UNION ALL SELECT 'Diet Assessment & Nutritional Status',          4
    UNION ALL SELECT 'Meal Planning & Therapeutic Diets',             5
    UNION ALL SELECT 'Weight Management & Obesity',                   6
    UNION ALL SELECT 'Clinical Nutrition — Diabetes & Heart Health',  7
    UNION ALL SELECT 'Sports & Fitness Nutrition',                    8
    UNION ALL SELECT 'Diet for Special Conditions',                   9
    UNION ALL SELECT 'Diet Counselling & Communication Skills',       10
    UNION ALL SELECT 'Food Safety, Labelling & Regulations',          11
    UNION ALL SELECT 'Career in Nutrition — Platform & Practice',     12
  ) s
  WHERE c.type = 'long'
    AND NOT EXISTS (SELECT 1 FROM course_sections cs WHERE cs.course_id = c.id LIMIT 1);

  -- ── Short courses ─────────────────────────────────────────────────────────────
  INSERT INTO course_sections (course_id, title, sort_order, is_active)
  SELECT c.id, s.title, s.sort_order, 1
  FROM courses c
  JOIN (
    SELECT 'Introduction & Course Overview'       AS title, 1 AS sort_order
    UNION ALL SELECT 'Core Nutrition Concepts',               2
    UNION ALL SELECT 'Diet Planning Fundamentals',            3
    UNION ALL SELECT 'Practical Case Studies',                4
    UNION ALL SELECT 'Lifestyle & Wellness',                  5
    UNION ALL SELECT 'Assessment & Certification',            6
  ) s
  WHERE c.type = 'short'
    AND NOT EXISTS (SELECT 1 FROM course_sections cs WHERE cs.course_id = c.id LIMIT 1);
`;

export const down = `
  DELETE cs FROM course_sections cs
  INNER JOIN courses c ON cs.course_id = c.id
  WHERE NOT EXISTS (SELECT 1 FROM course_lectures cl WHERE cl.section_id = cs.id LIMIT 1);
`;
