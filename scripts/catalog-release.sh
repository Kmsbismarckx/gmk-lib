#!/bin/sh
set -eu
umask 077

fail() {
    printf '%s\n' "$*" >&2
    exit 1
}

absolute_path() {
    case "$1" in
        /*) printf '%s\n' "$1" ;;
        *) printf '%s/%s\n' "$PWD" "$1" ;;
    esac
}

usage() {
    fail "Usage: $0 SERVER update LIVE CANDIDATE BACKUP_DIR
       $0 SERVER restore LIVE BACKUP"
}

case "$#:${2:-}" in
    5:update|4:restore) ;;
    *) usage ;;
esac

server=$(absolute_path "$1")
action=$2
live=$(absolute_path "$3")
source_db=$(absolute_path "$4")
[ -x "$server" ] || fail "Server binary is not executable: $server"
[ -f "$source_db" ] || fail "SQLite source is not a regular file: $source_db"
if [ -L "$live" ]; then
    live=$(realpath "$live") || fail "Cannot resolve live database symlink: $3"
fi
if [ "$action" = update ] || [ -e "$live" ]; then
    [ -f "$live" ] || fail "Live database is not a regular file: $live"
fi

check_live_sidecars() {
    for suffix in -wal -shm -journal; do
        if [ -e "$live$suffix" ] || [ -L "$live$suffix" ]; then
            fail "SQLite sidecar exists: $live$suffix. Close SQLite tools and resolve it before retrying."
        fi
    done
}

snapshot() (
    cd "$2"
    sqlite3 -batch -bail -readonly "$1" '.backup catalog.sqlite3'
    sqlite3 -batch -bail catalog.sqlite3 'PRAGMA journal_mode=DELETE;' >/dev/null
    "$server" validate "$PWD/catalog.sqlite3"
)

stage="$live.release-lock"
mkdir "$stage" || fail "Cannot acquire catalog release lock: $stage"
backup_stage=
cleanup() {
    rm -rf "$stage"
    if [ -n "$backup_stage" ]; then
        rm -rf "$backup_stage"
    fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

check_live_sidecars
snapshot "$source_db" "$stage"

if [ "$action" = update ]; then
    backup_dir=$(absolute_path "$5")
    backup_stage=$(mktemp -d "$backup_dir/catalog.XXXXXXXX")
    mkdir "$backup_stage/.staging"
    snapshot "$live" "$backup_stage/.staging"
    mv "$backup_stage/.staging/catalog.sqlite3" "$backup_stage/catalog.sqlite3"
    rmdir "$backup_stage/.staging"
    backup="$backup_stage/catalog.sqlite3"
    backup_stage=
    printf 'Backup saved at %s\n' "$backup"
fi

check_live_sidecars
mv -f "$stage/catalog.sqlite3" "$live"
printf 'Catalog installed at %s. Restart the server to load it.\n' "$live"
