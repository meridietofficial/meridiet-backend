export const up = `
  INSERT INTO course_sections (course_id, title, sort_order, is_active)
  SELECT 1, s.title, s.sort_order, 1
  FROM (
    SELECT 'Introduction to Nutrition & Dietetics' AS title, 1 AS sort_order
    UNION ALL SELECT 'Macronutrients — Carbohydrates, Proteins & Fats', 2
    UNION ALL SELECT 'Micronutrients — Vitamins & Minerals', 3
    UNION ALL SELECT 'Diet Assessment & Nutritional Status', 4
    UNION ALL SELECT 'Meal Planning & Therapeutic Diets', 5
    UNION ALL SELECT 'Weight Management & Obesity', 6
    UNION ALL SELECT 'Clinical Nutrition — Diabetes & Heart Health', 7
    UNION ALL SELECT 'Sports & Fitness Nutrition', 8
    UNION ALL SELECT 'Diet for Special Conditions', 9
    UNION ALL SELECT 'Diet Counselling & Communication Skills', 10
    UNION ALL SELECT 'Food Safety, Labelling & Regulations', 11
    UNION ALL SELECT 'Career in Nutrition — Platform & Practice', 12
  ) s
  WHERE EXISTS (SELECT 1 FROM courses WHERE id = 1)
    AND NOT EXISTS (SELECT 1 FROM course_sections WHERE course_id = 1 LIMIT 1);
`;

export const down = `
  DELETE FROM course_sections WHERE course_id = 1;
`;
