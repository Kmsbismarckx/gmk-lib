PRAGMA foreign_keys = ON;

BEGIN;
INSERT INTO sets (id, name) VALUES
  ('demo-orbit', 'Demo Orbit'),
  ('demo-grove', 'Demo Grove');

INSERT INTO rounds (set_id, id, number, designer, year, date, source) VALUES
  ('demo-orbit', 'r1', 1, 'Demo Studio', 2021, '2021-05-01', 'https://example.com/demo-orbit/r1'),
  ('demo-orbit', 'r2', 2, 'Demo Studio', 2024, '2024-06-15', 'https://example.com/demo-orbit/r2'),
  ('demo-grove', 'r1', 1, 'Demo Works', 2024, '2024-01-20', 'https://example.com/demo-grove/r1');

INSERT INTO round_aliases (set_id, round_id, position, alias) VALUES
  ('demo-orbit', 'r2', 0, 'Studio D');

INSERT INTO round_swatches (set_id, round_id, position, color, hex) VALUES
  ('demo-orbit', 'r1', 0, 'blue', '#4C6CA5'),
  ('demo-orbit', 'r2', 0, 'purple', '#A486BE'),
  ('demo-orbit', 'r2', 1, 'white', '#F6F5F1'),
  ('demo-grove', 'r1', 0, 'green', '#76936D');

INSERT INTO round_kits (set_id, round_id, position, name) VALUES
  ('demo-orbit', 'r1', 0, 'Base'),
  ('demo-orbit', 'r2', 0, 'Base'),
  ('demo-orbit', 'r2', 1, 'Spacebars'),
  ('demo-grove', 'r1', 0, 'Base');
COMMIT;
