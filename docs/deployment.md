# Deploy GMK Library

Run GMK Library on a Linux host with systemd. Caddy terminates HTTPS and forwards requests to the Rust server on loopback. Keep the executable and SQLite snapshots in separate versioned directories on persistent storage. The server reads its database at startup, so a change of snapshot takes effect after a restart. [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [Automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [systemd services](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

## Prepare a release

Build from the commit being released on Linux for the host's architecture and libc. Use the repository Rust version or later, SQLite CLI for snapshots, and one operator at a time for promotion and rollback.

```sh
cargo build --release --locked
```

Create a dedicated `gmk-library` system user and group. Give the service user read and directory traversal access. Keep the release directories writable only by the operator. Provision these persistent paths:

```text
/opt/gmk-library/releases/<commit>/gmk-library
/opt/gmk-library/current -> releases/<commit>
/var/lib/gmk-library/catalog/<release>.sqlite3
/var/lib/gmk-library/catalog/live.sqlite3 -> <release>.sqlite3
```

Install the executable with mode `0755`. Prepare each catalog file from an approved snapshot or SQLite backup in a staging directory. From that directory, for example:

```sh
sqlite3 -batch -bail -readonly /path/to/source.sqlite3 '.backup candidate.sqlite3'
sqlite3 -batch -bail -readonly candidate.sqlite3 \
  'PRAGMA integrity_check; PRAGMA foreign_key_check;'
```

Expect exactly `ok` and no foreign-key rows. Install the candidate under a new release name and keep the previous binary and snapshot. Store copies of approved SQLite snapshots off the host and record the commit, snapshot filename, and checksum for each release. [SQLite CLI backup command](https://sqlite.org/cli.html#special_commands_to_sqlite3_dot_commands_) · [SQLite integrity and foreign-key checks](https://sqlite.org/pragma.html#pragma_integrity_check)

## Configure systemd and HTTPS

Install this as `/etc/systemd/system/gmk-library.service`.

```ini
[Unit]
Description=GMK Library
After=network.target

[Service]
User=gmk-library
Group=gmk-library
Environment=GMK_BIND=127.0.0.1:3000
Environment=GMK_DB_PATH=/var/lib/gmk-library/catalog/live.sqlite3
ExecStart=/opt/gmk-library/current/gmk-library
Restart=on-failure
RestartSec=2s
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

Point the hostname to the host and make TCP ports 80 and 443 reachable for Caddy. Substitute the actual hostname in the Caddyfile and leave the Rust listener on loopback.

```caddyfile
catalog.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

With the initial links set to approved artifacts, start the services and validate the proxy configuration before reloading it. [Running Caddy as a service](https://caddyserver.com/docs/running)

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now gmk-library
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
```

## Verify and roll back

1. Before promotion, run the candidate binary against the candidate catalog on a second loopback port using `GMK_BIND=127.0.0.1:3001` and the candidate's absolute `GMK_DB_PATH`. Open the catalog, search for a known Set, apply Main Colors and a Group Buy Year, open the Matching Round and select a Kit with preview data.
2. Record the two current link targets with `readlink`. Move a new symlink over each changed pointer using a rename within its parent directory. For example, on the Linux host and as the operator:

   ```sh
   ln -s releases/NEW_COMMIT /opt/gmk-library/current.next
   mv -Tf /opt/gmk-library/current.next /opt/gmk-library/current
   ln -s NEW_CATALOG.sqlite3 /var/lib/gmk-library/catalog/live.next
   mv -Tf /var/lib/gmk-library/catalog/live.next /var/lib/gmk-library/catalog/live.sqlite3
   sudo systemctl restart gmk-library
   ```

3. Check `systemctl is-active gmk-library` and fetch the HTTPS home page with `curl --fail --silent --show-error https://catalog.example.com/`. Repeat the search, filters, Matching Round and Kit checks through HTTPS. Also open a Kit URL directly and check a known missing preview. Inspect errors with `journalctl -u gmk-library -n 50`.
4. If a check fails, restore the previous executable link, the previous catalog link, or both as the compatible pair tested before promotion. Use the same staged-link rename and restart. Repeat the HTTPS checks. Keep versioned database files immutable so restoring a link does not overwrite the failed candidate or the known-good snapshot.

The public hostname, TLS issuance, and systemd service must be checked on the actual host during the first deployment.
