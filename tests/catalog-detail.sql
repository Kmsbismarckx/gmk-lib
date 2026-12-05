PRAGMA foreign_keys = ON;

BEGIN;
INSERT INTO round_images VALUES
  ('demo-orbit', 'r2', 1, 'https://example.com/demo-orbit/alternate.png'),
  ('demo-orbit', 'r2', 2, 'https://example.com/demo-orbit/spacebars.png');
INSERT INTO round_kit_images VALUES
  ('demo-orbit', 'r2', 1, 0, 'https://example.com/demo-orbit/spacebars.png');
COMMIT;
