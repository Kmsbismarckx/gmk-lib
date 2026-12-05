PRAGMA foreign_keys = ON;

BEGIN;
CREATE TABLE sets (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE rounds (
  set_id TEXT NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  number INTEGER NOT NULL CHECK (number > 0),
  designer TEXT NOT NULL,
  year INTEGER,
  date TEXT,
  source TEXT NOT NULL,
  PRIMARY KEY (set_id, id),
  UNIQUE (set_id, number)
);
CREATE TABLE round_aliases (
  set_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  alias TEXT NOT NULL,
  PRIMARY KEY (set_id, round_id, position),
  FOREIGN KEY (set_id, round_id) REFERENCES rounds(set_id, id) ON DELETE CASCADE
);
CREATE TABLE round_swatches (
  set_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  color TEXT NOT NULL,
  hex TEXT NOT NULL,
  PRIMARY KEY (set_id, round_id, position),
  FOREIGN KEY (set_id, round_id) REFERENCES rounds(set_id, id) ON DELETE CASCADE
);
CREATE TABLE round_images (
  set_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  url TEXT NOT NULL,
  PRIMARY KEY (set_id, round_id, position),
  FOREIGN KEY (set_id, round_id) REFERENCES rounds(set_id, id) ON DELETE CASCADE
);
CREATE TABLE round_kits (
  set_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  name TEXT NOT NULL,
  PRIMARY KEY (set_id, round_id, position),
  FOREIGN KEY (set_id, round_id) REFERENCES rounds(set_id, id) ON DELETE CASCADE
);
CREATE INDEX sets_name ON sets(name COLLATE NOCASE);
CREATE INDEX rounds_year_date ON rounds(year, date);
CREATE INDEX rounds_designer ON rounds(designer COLLATE NOCASE);
CREATE INDEX round_swatches_color ON round_swatches(color, set_id, round_id);
CREATE TABLE round_kit_images (
          set_id TEXT NOT NULL,
          round_id TEXT NOT NULL,
          kit_position INTEGER NOT NULL,
          position INTEGER NOT NULL CHECK (position >= 0),
          url TEXT NOT NULL,
          PRIMARY KEY (set_id, round_id, kit_position, position),
          FOREIGN KEY (set_id, round_id, kit_position)
            REFERENCES round_kits(set_id, round_id, position) ON DELETE CASCADE
        );

CREATE TABLE round_details (
  set_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  profile TEXT,
  gb_open TEXT,
  gb_close TEXT,
  date_source TEXT,
  color_codes TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (set_id, round_id),
  FOREIGN KEY (set_id, round_id) REFERENCES rounds(set_id, id) ON DELETE CASCADE
);

PRAGMA user_version = 3;
COMMIT;
