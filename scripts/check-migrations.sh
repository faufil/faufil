#!/usr/bin/env bash
# Guards against the classic parallel-branch collision: two branches generating
# drizzle migrations with the same sequence number. Run before opening a PR
# that touches packages/db, and in CI.
set -e
cd "$(dirname "$0")/.."

dups=$(ls packages/db/migrations/*.sql | xargs -n1 basename | sed 's/_.*//' | sort | uniq -d)
if [ -n "$dups" ]; then
  echo "FAIL: duplicate migration prefix(es): $dups"
  echo "Rebase on latest main and regenerate your migration (do not hand-edit numbers)."
  exit 1
fi

# drizzle-kit's own consistency check (journal vs snapshots vs SQL files).
(cd packages/db && pnpm exec drizzle-kit check)
echo "check-migrations: OK"
