#!/usr/bin/env bash
# Dump a remote Postgres DB to a local file (run only when you have network access).
# After that, use postgres_restore_local.sh — the app uses DATABASE_URL to localhost only.
#
# Example (non-interactive):
#   export PGHOST=165.99.50.136
#   export PGPORT=4423
#   export PGUSER=dashboard_niete
#   export PGDATABASE=dashboard_niete
#   export PGPASSWORD='your-secret'
#   ./scripts/postgres_dump_remote.sh ./backups/dashboard.dump
#
# Plain SQL instead of custom format:
#   ./scripts/postgres_dump_remote.sh ./backups/dashboard.sql --format=plain
#
set -euo pipefail

: "${PGHOST:?Set PGHOST to the remote host}"
: "${PGDATABASE:?Set PGDATABASE to the remote database name}"
: "${PGUSER:?Set PGUSER}"

OUT="${1:?Usage: $0 /path/to/backup.dump [extra pg_dump options]}"
shift || true

mkdir -p "$(dirname "$OUT")"

# Default: custom format (best for pg_restore). Override with e.g. --format=plain
if [[ "$*" == *"--format"* ]] || [[ "$*" == *"-F"* ]]; then
  pg_dump -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "$PGDATABASE" --file "$OUT" "$@"
else
  pg_dump -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "$PGDATABASE" -F c --file "$OUT" "$@"
fi

echo "Wrote: $OUT"
