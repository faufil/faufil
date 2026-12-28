#!/usr/bin/env bash
# Daily Postgres backup for the managed cloud tier. Run by
# backup-cronjob.yaml. Streams a `pg_dump` straight into an off-cluster restic
# repository, which gives encryption at rest; nothing unencrypted ever touches disk.
#
# This script only ADDS copies, it never removes one. The destination runs
# rest-server in --append-only, so a compromised cluster cannot erase the history, and a
# removal from here would fail with 403 (restic rewrites data first, so the repository
# would also grow) and stop the script before the navis-backup heartbeat. Old copies are
# sorted out by hand on the watcher: infra/supervision/trier-sauvegardes.sh.
#
# Restore is the sibling pg-restore.sh (the TimescaleDB pre/post_restore sequence a
# plain pg_restore of hypertables needs). A backup that is never restored is not a
# backup — see infra/k8s/README.md for the tested end-to-end procedure.
#
# The destination is a `rest-server` on another machine, not OVH object storage.
# This script needs no change for that: it only ever reads RESTIC_REPOSITORY, and restic
# picks the backend from the URL scheme. That is also why it would work unchanged against
# sftp: or s3: if the destination moves again.
#
# Env (from navis-secrets):
#   DATABASE_URL          postgres://navis:…@postgres:5432/navis
#   RESTIC_REPOSITORY     rest:https://<user>:<pass>@<host>/navis-pg  (secret: carries
#                         the rest-server credentials inline, restic's rest: backend
#                         having no dedicated auth env vars)
#   RESTIC_PASSWORD       repository encryption passphrase — NOT the rest-server password
# `restic` is provided on PATH by the init container (see the CronJob); `pg_dump` is
# native to the version-matched timescaledb image.
#
# bash + `pipefail` is load-bearing, NOT stylistic: this streams `pg_dump | restic` and
# POSIX sh's `set -e` only checks the *last* command, so a mid-stream pg_dump crash would
# otherwise let restic snapshot a truncated/empty stream and exit 0 — a green job with a
# silently corrupt backup, the worst failure mode. With pipefail the pipeline's failure
# aborts the script before the heartbeat below reports a backup that does not exist.
set -euo pipefail

TS="$(date -u +%Y%m%dT%H%M%SZ)"

# `-Fc` (custom, compressed) is the pg_restore-friendly format and carries the full
# TimescaleDB catalog the restore sequence needs. `--no-owner --no-privileges` so the
# dump restores cleanly under whatever role the target uses. pg_dump is version-matched
# to the pg16 server (same image), avoiding cross-version SET-parameter noise.
# Streamed straight into restic — no plaintext dump file on disk.
pg_dump -Fc --no-owner --no-privileges "$DATABASE_URL" \
	| restic backup --stdin --stdin-filename "navis-${TS}.dump" --tag navis-pg --host navis-cluster

echo "backup ok: navis-${TS}.dump"

# The backup signals its OWN success, deliberately after
# `restic backup` above: `set -euo pipefail` (see the file header) guarantees a
# pg_dump or restic failure aborts the script before this line is ever reached, so a
# ping here means a complete snapshot exists, not merely "the process ran".
# Nothing queries this CronJob for that fact — Uptime Kuma alerts when the ping stops
# arriving (a dead man's switch), and this is the one heartbeat pinged
# outside supervision-heartbeat.ts, because the backup already has everything it needs
# to report itself with no second component to query and no restic secret to share.
#
# Both UPTIME_PUSH_BACKUP absent (self-hosted without supervision, a nominal default —
# see secret.example.yaml) and curl being unavailable in this image degrade silently:
# neither may ever fail this script after a real backup has already succeeded.
if [ -n "${UPTIME_PUSH_BACKUP:-}" ]; then
	if command -v curl >/dev/null 2>&1; then
		curl -fsS -m 10 "$UPTIME_PUSH_BACKUP" >/dev/null 2>&1 \
			&& echo "heartbeat: navis-backup pinged" \
			|| echo "heartbeat: navis-backup ping failed (backup itself is fine, see above)"
	else
		echo "heartbeat: navis-backup skipped, curl not available in this image"
	fi
else
	echo "heartbeat: navis-backup skipped, UPTIME_PUSH_BACKUP not set"
fi
