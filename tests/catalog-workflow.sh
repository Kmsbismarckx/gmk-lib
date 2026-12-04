#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
cargo build --locked
server="$PWD/target/debug/gmk-library"
work=$(mktemp -d)
server_pid=
stop_server() {
    if [ -n "$server_pid" ]; then
        kill "$server_pid" 2>/dev/null || true
        wait "$server_pid" 2>/dev/null || true
        server_pid=
    fi
}
trap 'stop_server; rm -rf "$work"' EXIT

start_server() {
    GMK_DB_PATH="$live" GMK_BIND=127.0.0.1:0 "$server" >"$work/server.log" 2>&1 &
    server_pid=$!
    for attempt in 1 2 3 4 5; do
        url=$(sed -n 's/^GMK Library · //p' "$work/server.log")
        if [ -n "$url" ]; then
            return
        fi
        sleep 1
    done
    cat "$work/server.log" >&2
    exit 1
}

check_page() {
    curl -fsS --max-time 5 "$url/sets/demo-orbit/r2" >"$work/page.html"
    grep -Fq "<h1>$1</h1>" "$work/page.html"
}

real_live="$work/live.sqlite3"
live="$work/current.sqlite3"
candidate="$work/catalog.sqlite3"
cat data/schema.sql data/demo.sql | sqlite3 -batch -bail "$real_live"
ln -s live.sqlite3 "$live"
mkdir "$work/backups"
cat >"$work/update.sql" <<'SQL'
PRAGMA foreign_keys = ON;
BEGIN;
UPDATE sets SET name = 'Demo Orbit Updated' WHERE id = 'demo-orbit';
COMMIT;
SQL
(cd "$work" && sqlite3 -batch -bail -readonly "$live" '.backup catalog.sqlite3')
sqlite3 -batch -bail "$candidate" < "$work/update.sql"
report=$(GMK_DB_PATH="$work/unused.sqlite3" "$server" validate "$candidate")
test "$report" = 'Catalog valid (2 sets, 3 rounds)'
start_server
check_page 'Demo Orbit'
sh scripts/catalog-release.sh "$server" update \
    "$live" "$candidate" "$work/backups" >"$work/update.log"
cat "$work/update.log"
check_page 'Demo Orbit'
test -L "$live"
stop_server
start_server
check_page 'Demo Orbit Updated'

cp "$real_live" "$work/before-failure.sqlite3"
sqlite3 -batch -bail "$candidate" \
    "UPDATE rounds SET source = 'invalid' WHERE set_id = 'demo-orbit';"
if sh scripts/catalog-release.sh "$server" update \
    "$live" "$candidate" "$work/backups" >"$work/rejected.log" 2>&1
then
    printf '%s\n' 'Invalid candidate was accepted' >&2
    exit 1
fi
grep -Fq 'Invalid set in catalog: demo-orbit' "$work/rejected.log"
cmp "$real_live" "$work/before-failure.sqlite3"

set -- "$work/backups"/catalog.*/catalog.sqlite3
test "$#" -eq 1
backup=$1
grep -Fxq "Backup saved at $backup" "$work/update.log"
"$server" validate "$backup"
touch "$real_live-wal"
if sh scripts/catalog-release.sh "$server" restore "$live" "$backup" >"$work/sidecar.log" 2>&1
then
    printf '%s\n' 'Restore proceeded with a live SQLite sidecar' >&2
    exit 1
fi
grep -Fq 'SQLite sidecar exists' "$work/sidecar.log"
cmp "$real_live" "$work/before-failure.sqlite3"
test -f "$real_live-wal"
rm "$real_live-wal"
sh scripts/catalog-release.sh "$server" restore "$live" "$backup"
stop_server
start_server
check_page 'Demo Orbit'
test -L "$live"
stop_server

sqlite3 -batch -bail "$work/empty.sqlite3" < data/schema.sql
mkdir "$work/empty-backups"
sh scripts/catalog-release.sh "$server" update \
    "$work/empty.sqlite3" "$backup" "$work/empty-backups"
set -- "$work/empty-backups"/catalog.*/catalog.sqlite3
test "$#" -eq 1
report=$("$server" validate "$1")
test "$report" = 'Catalog valid (0 sets, 0 rounds)'
