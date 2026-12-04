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
    GMK_DB_PATH="$work/live.sqlite3" GMK_BIND=127.0.0.1:0 "$server" >"$work/server.log" 2>&1 &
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

cat data/schema.sql data/demo.sql | sqlite3 -batch -bail "$work/candidate.sqlite3"
GMK_DB_PATH="$work/unused.sqlite3" "$server" validate "$work/candidate.sqlite3" | grep -Fx 'Catalog valid (2 sets, 3 rounds)'

mkdir "$work/backups"
cp "$work/candidate.sqlite3" "$work/live.sqlite3"
sqlite3 -batch -bail "$work/candidate.sqlite3" \
    "UPDATE sets SET name = 'Demo Orbit Updated' WHERE id = 'demo-orbit';"
start_server
check_page 'Demo Orbit'
sh scripts/catalog-release.sh "$server" update \
    "$work/live.sqlite3" "$work/candidate.sqlite3" "$work/backups"
check_page 'Demo Orbit'
stop_server
start_server
check_page 'Demo Orbit Updated'

cp "$work/live.sqlite3" "$work/before-failure.sqlite3"
sqlite3 -batch -bail "$work/candidate.sqlite3" \
    "UPDATE rounds SET source = 'invalid' WHERE set_id = 'demo-orbit';"
if sh scripts/catalog-release.sh "$server" update \
    "$work/live.sqlite3" "$work/candidate.sqlite3" "$work/backups" >"$work/rejected.log" 2>&1
then
    printf '%s\n' 'Invalid candidate was accepted' >&2
    exit 1
fi
grep -Fq 'Invalid set in catalog: demo-orbit' "$work/rejected.log"
cmp "$work/live.sqlite3" "$work/before-failure.sqlite3"

set -- "$work/backups"/catalog.*/catalog.sqlite3
test "$#" -eq 1
backup=$1
"$server" validate "$backup"
touch "$work/live.sqlite3-wal"
if sh scripts/catalog-release.sh "$server" restore "$work/live.sqlite3" "$backup" >"$work/sidecar.log" 2>&1
then
    printf '%s\n' 'Restore proceeded with a live SQLite sidecar' >&2
    exit 1
fi
grep -Fq 'SQLite sidecar exists' "$work/sidecar.log"
cmp "$work/live.sqlite3" "$work/before-failure.sqlite3"
test -f "$work/live.sqlite3-wal"
rm "$work/live.sqlite3-wal"
sh scripts/catalog-release.sh "$server" restore "$work/live.sqlite3" "$backup"
stop_server
start_server
check_page 'Demo Orbit'
