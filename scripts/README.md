# Local Postgres sync (no live DB at app runtime)

The backend should use **`DATABASE_URL` → localhost** only. Leave **`DATA_DATABASE_URL` empty** in `backend/.env` so all questions hit your local copy.

## 1. While you have network: dump the remote database

Install client tools: `sudo apt install postgresql-client-16` (or your server major version).

```bash
export PGHOST=<remote-host>
export PGPORT=<remote-port>
export PGUSER=<user>
export PGDATABASE=<database>
export PGPASSWORD='<password>'

./scripts/postgres_dump_remote.sh ./backups/remote.dump
```

## 2. Start local Postgres

From the repo root:

```bash
docker compose up -d postgres
```

## 3. Restore into local `chatsql` (offline)

```bash
chmod +x ./scripts/postgres_restore_local.sh
./scripts/postgres_restore_local.sh ./backups/remote.dump
```

- **`.sql` files** are applied with `psql`.
- **Custom `.dump`** files use `pg_restore`.

If tables already exist and you get conflicts, either use a **fresh volume** (`docker compose down -v` — **deletes local data**), or pass extra restore options:

```bash
PGRESTORE_EXTRA_ARGS="--data-only" ./scripts/postgres_restore_local.sh ./backups/remote.dump
```

(Only works if the schema already matches.)

## 4. Run the app

```bash
# backend/.env — local only, no DATA_DATABASE_URL
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/chatsql
```

Start the backend; it runs migrations on the same DB. If the dump replaced objects the migrations expect, you may need to align schema or re-seed.

## Security

Never commit `./backups/*.dump` or passwords. The `backups/` directory is gitignored.
