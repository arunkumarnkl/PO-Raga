#!/usr/bin/env bash
set -euo pipefail
umask 077
test "${#BACKUP_PASSPHRASE}" -ge 32
mkdir -p /tmp/raga-backup
work=$(mktemp -d)
trap 'rm -rf "$work"; rm -f /tmp/raga-backup/database.sql' EXIT
cd "$SOURCE_DIR"
node "$GITHUB_WORKSPACE/control/scripts/raga-hub-navigation-release-release-check.mjs" snapshot
npx --no-install wrangler d1 export DB --remote --config wrangler.production.toml --output /tmp/raga-backup/database.sql >"$work/export.log" 2>&1 || { echo "D1 export failed"; exit 1; }
node "$GITHUB_WORKSPACE/control/scripts/raga-hub-navigation-release-release-check.mjs" snapshot-after
python3 "$GITHUB_WORKSPACE/control/scripts/raga-beer-verify-backup.py" /tmp/raga-backup/database.sql "$SNAPSHOT_PATH"
tar -C /tmp/raga-backup -cf "$work/backup.tar" database.sql snapshot.json
printf '%s' "$BACKUP_PASSPHRASE" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --symmetric --cipher-algo AES256 --output /tmp/raga-backup/backup.tar.gpg "$work/backup.tar"
printf '%s' "$BACKUP_PASSPHRASE" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --decrypt /tmp/raga-backup/backup.tar.gpg > "$work/verified.tar"
cmp "$work/backup.tar" "$work/verified.tar"
sha256sum /tmp/raga-backup/backup.tar.gpg | cut -d' ' -f1 > /tmp/raga-backup/backup.sha256
rm -f /tmp/raga-backup/database.sql

