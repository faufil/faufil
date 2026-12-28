#!/usr/bin/env sh
# Restore a Postgres backup taken by pg-backup.sh. Disaster-recovery is a
# deliberate manual action, so this is a standalone script (not a CronJob): run it
# from a pod that can reach both the restic repo and the target database.
#
# CRITICAL — TimescaleDB: a plain `pg_restore` of a database with hypertables
# mis-restores them (chunks land as flat tables, or the load fails). The load MUST be
# wrapped in `timescaledb_pre_restore()` … `timescaledb_post_restore()`. This exact
# sequence was verified end-to-end (5-row `positions` hypertable + its chunk survive,
# row counts consistent) — see infra/k8s/README.md.
#
# Usage:
#   pg-restore.sh <target-database-url> [snapshot-id]      # default snapshot: latest
# The target should be a FRESH, empty database. Env: RESTIC_REPOSITORY / RESTIC_PASSWORD
# / AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, same as the backup.
#
# Same rule as the self-hosted restore: never load over the database in service.
# Here the script never drops nor renames anything, the operator names a new database and
# switches the API to it once the check below passes; a failed load exits non-zero.
set -eu

TARGET="${1:?usage: pg-restore.sh <target-database-url> [snapshot-id]}"
SNAPSHOT="${2:-latest}"
WORK="$(mktemp -d)"

# Pull the stored dump out of restic (decrypts on the way).
restic restore "$SNAPSHOT" --tag navis-pg --target "$WORK"
DUMP="$(ls "$WORK"/*.dump | head -1)"
# `${TARGET##*@}` and not `$TARGET`: the URL carries the database password inline, and
# this line lands in `kubectl logs` of whatever Job runs the restore, where it persists
# until the Job is deleted and is readable by anything with log access to the namespace.
# Printing host:port/database is enough to confirm you are not about to overwrite prod,
# which is the only reason this line exists.
echo "restoring $DUMP → ${TARGET##*@}"

# The TimescaleDB restore sequence.
psql "$TARGET" -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS timescaledb;"
psql "$TARGET" -v ON_ERROR_STOP=1 -c "SELECT timescaledb_pre_restore();"

# pg_restore continues past per-object errors by default (some are benign — e.g. an
# already-present extension) but exits non-zero if any occurred. Capture that rather than
# swallowing it with `|| true`, so a genuinely failed load is SURFACED, not reported as ok.
set +e
pg_restore --no-owner --no-privileges --dbname "$TARGET" "$DUMP"
RC=$?
set -e

# post_restore must run regardless, to re-enable the hypertables.
psql "$TARGET" -v ON_ERROR_STOP=1 -c "SELECT timescaledb_post_restore();"
rm -rf "$WORK"

if [ "$RC" -ne 0 ]; then
	echo "FAILED: pg_restore reported errors (exit $RC). Inspect the output above; do NOT switch anything to this database."
	exit 1
fi
echo "restore finished — VERIFY: SELECT count(*) FROM positions; and the hypertables (\\dt / timescaledb_information.hypertables)"
