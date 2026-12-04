# Release or restore the SQLite catalog

Run these commands from the repository root with Rust and the SQLite CLI (`sqlite3`) installed. Run the release tool as the same operating-system user that starts the server. Keep the candidate, SQL edits, and backups outside Git.

## Prepare and validate an update

Use the absolute path configured as `GMK_DB_PATH` for `live`. If the server uses the repository default, set `live="$PWD/data/catalog.sqlite3"` instead. If the configured path is a symlink, the release tool uses `realpath` to replace its target and keeps the symlink in place.

```sh
live="$HOME/gmk-library/catalog.sqlite3"
backups="$HOME/gmk-library/backups"
cargo build --locked
server="$PWD/target/debug/gmk-library"
mkdir -p "$backups"
work=$(mktemp -d)
candidate="$work/catalog.sqlite3"
edits="$HOME/gmk-library/update.sql"
```

Use one operator at a time. Close external SQLite tools and stop any other catalog writers before taking the snapshot, and leave them stopped until the release is complete. The running GMK Library server can keep serving its in-memory catalog.

Write the intended edits to `$edits` inside a transaction. Begin the file with `PRAGMA foreign_keys = ON;` and `BEGIN;`, and end it with `COMMIT;`. Take a SQLite snapshot of the live catalog and apply the edits to the candidate.

```sh
(cd "$work" && sqlite3 -batch -bail -readonly "$live" '.backup catalog.sqlite3') &&
  sqlite3 -batch -bail "$candidate" < "$edits" &&
  "$server" validate "$candidate"
```

The validator checks SQLite integrity, foreign keys, and the same schema and catalog records the server reads on startup. It reports the set and round counts. Compare these with the intended change. To preview the edit through the web UI, launch a separate server with `GMK_DB_PATH="$candidate" GMK_BIND=127.0.0.1:3001 "$server"`, inspect the affected pages, then stop the preview.

If snapshotting, applying SQL, or validation fails, stop and prepare a fresh candidate after fixing the reported error. The live file and running server are unaffected.

## Install the candidate

```sh
sh scripts/catalog-release.sh "$server" update "$live" "$candidate" "$backups"
```

The tool stages and validates the candidate, then creates and validates a separate SQLite backup of the current live database. Record the printed backup path. The tool installs the new file with a rename on the live file's filesystem. It refuses to replace a live database with a `-wal`, `-shm`, or `-journal` sidecar. Close SQLite clients and have SQLite finish any checkpoint or recovery before retrying. Keep sidecars with the database until SQLite resolves them.

On failure before installation, the previous live file stays in place. If a backup path was printed, that backup is available. If interrupted and unsure whether installation completed, validate `"$live"` and inspect the affected records before restarting. An interrupted tool can leave a lock directory at the resolved database path with a `.release-lock` suffix. Once you confirm that the tool is no longer running, remove that exact directory before retrying.

After installation, restart GMK Library using its usual start command and the same `GMK_DB_PATH`. The process reads the catalog at startup, so a running process continues serving its old catalog until restarted. Check the home page and affected set or round pages after restart. If startup or the page check fails, restore the recorded backup.

## Restore a backup

Close external SQLite tools and stop other writers as for an update. Use the exact backup path recorded during the update.

```sh
backup="$backups/catalog.REPLACE_ME/catalog.sqlite3"
sh scripts/catalog-release.sh "$server" restore "$live" "$backup"
```

The tool validates a staged copy and installs it at the live path. It leaves the original backup available, and a failed restore before installation leaves the live path as it was. Restart with the same `GMK_DB_PATH`, then confirm that the earlier catalog appears on the home page and the affected set or round pages.

## Rehearse on demo data

With `curl` and `realpath` installed, run `sh tests/catalog-workflow.sh` from the repository root. The rehearsal uses temporary databases. It snapshots a demo catalog, applies a transactional SQL file, validates the candidate, installs it through a symlink while the old server stays up, and verifies the change after restart. It also checks that a bad update and a restore with a live SQLite sidecar leave the live catalog intact, restores the original catalog, and verifies that a schema-only database can be backed up during an update.
