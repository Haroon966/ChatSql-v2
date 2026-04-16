#!/bin/sh
set -e
# Persisted HF cache volume is often root-owned; fix so appuser (10001) can write models.
HF_ROOT="${HF_HOME:-/app/.cache/huggingface}"
mkdir -p "$HF_ROOT/hub" "$HF_ROOT/transformers" "$HF_ROOT/sentence_transformers"
mkdir -p /app/.cache/chatsql/vanna_chroma
chown -R 10001:10001 /app/.cache 2>/dev/null || true
# setpriv only changes uid/gid; HOME can still be /root, so asyncpg looks for SSL certs under
# /root/.postgresql and crashes with PermissionError. Point HOME at the app home.
export HOME=/app
exec setpriv --reuid=10001 --regid=10001 --clear-groups -- "$@"
