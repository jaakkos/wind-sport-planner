#!/bin/sh
set -eu
# Expand/contract migrations only — no automatic migrate down on SHA rollback.
if [ -n "${DATABASE_URL:-}" ]; then
  node node_modules/prisma/build/index.js migrate deploy
fi
exec node server.js
