#!/bin/sh
set -eu
# Expand/contract migrations only — no automatic migrate down on SHA rollback.
if [ -n "${DATABASE_URL:-}" ]; then
  node scripts/migrate-db.mjs
fi
exec node server.js
