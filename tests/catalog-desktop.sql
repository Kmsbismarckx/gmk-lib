PRAGMA foreign_keys = ON;

BEGIN;
INSERT INTO round_aliases VALUES ('demo-orbit', 'r2', 1, 'Spiral');
INSERT INTO round_swatches VALUES ('demo-orbit', 'r2', 2, 'blue', '#4C6CA5');
INSERT INTO round_images VALUES
  ('demo-orbit', 'r1', 0, 'https://example.com/demo-orbit/r1.png'),
  ('demo-orbit', 'r2', 0, 'https://example.com/demo-orbit/r2.png'),
  ('demo-grove', 'r1', 0, 'https://example.com/demo-grove/unavailable.png');
CREATE TEMP TABLE extra_sets (id TEXT);
WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 25)
INSERT INTO extra_sets SELECT printf('demo-extra-%02d', n) FROM numbers;
INSERT INTO sets SELECT id, id FROM extra_sets;
INSERT INTO rounds
  SELECT id, 'r1', 1, 'Demo Studio', 2021, NULL, 'https://example.com/' || id FROM extra_sets;
INSERT INTO round_swatches SELECT id, 'r1', 0, 'blue', '#4C6CA5' FROM extra_sets;
DROP TABLE extra_sets;
COMMIT;
