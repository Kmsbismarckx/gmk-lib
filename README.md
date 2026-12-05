# gmk-lib

GMK Library is a Rust web catalog for browsing GMK keycap sets and their group buy rounds.

## Run locally

Use Rust 1.90 or later. With a catalog at `data/catalog.sqlite3`, run:

```sh
cargo run --locked
```

Open <http://127.0.0.1:3000>. Set `GMK_DB_PATH` to use a different catalog file and `GMK_BIND` to change the listen address. Restart the server after updating the database so it reloads the catalog.

The app loads Segoe WP from `SegoeWP.ttf`, `SegoeWP-Light.ttf`, and `SegoeWP-Semibold.ttf` in the working directory. Set `GMK_FONT_DIR` to use another directory. When the files are absent, the interface uses the system font stack.

## Run with demo data

With the SQLite command-line tool installed, create a new demo database and point the server at it:

```sh
test ! -e data/demo.sqlite3 &&
  cat data/schema.sql data/demo.sql | sqlite3 -batch -bail data/demo.sqlite3 &&
  GMK_DB_PATH=data/demo.sqlite3 cargo run --locked
```

On subsequent runs, reuse the file with `GMK_DB_PATH=data/demo.sqlite3 cargo run --locked`. The demo records are fictional and use image placeholders.

`data/schema.sql` initializes a new database with the current schema. Keep the working SQLite file and full source catalog outside Git. See [catalog sources](data/README.md) for provenance.

## Operations

- [Deploy and roll back GMK Library](docs/deployment.md)
- [Host Round and Kit images with recorded permissions](docs/catalog-image-hosting.md)
