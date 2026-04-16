#!/bin/bash
set -euo pipefail
# Langfuse expects its own database on the same Postgres instance.
if psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -tc \
  "SELECT 1 FROM pg_database WHERE datname = 'langfuse'" | grep -q 1; then
  echo "Database langfuse already exists"
else
  echo "Creating database langfuse"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres -c "CREATE DATABASE langfuse;"
fi
