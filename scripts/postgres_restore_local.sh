#!/usr/bin/env bash
# Restore a pg_dump file into the local Docker Postgres from docker-compose (offline OK).
# Target defaults: container chatsql-postgres, database chatsql.
#
# Usage:
#   docker compose -f docker-compose.yml up -d postgres
#   ./scripts/postgres_restore_local.sh ./backups/dashboard.dump
#
# Plain SQL:
#   ./scripts/postgres_restore_local.sh ./backups/dashboard.sql
#
# Extra pg_restore flags (e.g. --data-only or -n public):
#   PGRESTORE_EXTRA_ARGS="--data-only" ./scripts/postgres_restore_local.sh ./backups/x.dump
#
# If restore fails on existing objects, use a fresh volume or add --clean only on a DB
# that must be wiped (will remove local app tables too unless you restore selectively).
#
set -euo pipefail

CONTAINER="${POSTGRES_CONTAINER:-chatsql-postgres}"
DB="${POSTGRES_DB:-chatsql}"
PGU="${POSTGRES_USER:-postgres}"

die() { echo "ERROR: $*" >&2; exit 1; }

[[ -f "${1:-}" ]] || die "Usage: $0 /path/to/backup.(sql|dump)  — file not found: ${1:-}"

FILE=$1
FILE_DIR=$(cd "$(dirname "$FILE")" && pwd)
FILE_ABS="$FILE_DIR/$(basename "$FILE")"

docker container inspect "$CONTAINER" &>/dev/null || die "Container '$CONTAINER' not running. Start with: docker compose up -d postgres"

ext="${FILE_ABS##*.}"
ext_lc=$(printf '%s' "$ext" | tr '[:upper:]' '[:lower:]')

if [[ "$ext_lc" == "sql" ]]; then
  echo "Restoring SQL into $CONTAINER / $DB ..."
  docker exec -i "$CONTAINER" psql -U "$PGU" -d "$DB" -v ON_ERROR_STOP=1 < "$FILE_ABS"
  echo "Done."
  exit 0
fi

echo "Restoring custom-format archive into $CONTAINER / $DB ..."
docker cp "$FILE_ABS" "$CONTAINER:/tmp/pg_restore_chatsql.dump"
set +e
docker exec "$CONTAINER" pg_restore -U "$PGU" -d "$DB" --no-owner --no-acl \
  ${PGRESTORE_EXTRA_ARGS:-} /tmp/pg_restore_chatsql.dump
rc=$?
set -e
docker exec "$CONTAINER" rm -f /tmp/pg_restore_chatsql.dump

# pg_restore: 0 = ok, 1 = warnings, 2 = fatal
if [[ "$rc" -eq 2 ]]; then
  die "pg_restore failed (exit $rc). Try PGRESTORE_EXTRA_ARGS='--verbose' or fix conflicts (existing objects)."
fi
echo "Done (exit code $rc; 1 often means non-fatal warnings)."
