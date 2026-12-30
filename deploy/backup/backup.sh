#!/usr/bin/env bash
# Backup and restore of a self-hosted instance's database, and of its
# uploaded files through the offsite copy.
# Runs in the `backup` container (deploy/backup/Dockerfile); `deploy/faufil` calls it.
#
#   backup.sh loop       waits for 03:00 UTC every day, then backs up (service command)
#   backup.sh run        one backup now, then retention
#   backup.sh run --update
#                        the backup `deploy/faufil update` takes before its migrations: named
#                        faufil-<date>-update.dump, kept KEEP_UPDATE_DAYS days, and no
#                        retention runs (an update that stops early deletes nothing)
#   backup.sh list       available backups, most recent first
#   backup.sh prune      applies retention, local (7 daily, 4 weekly, update backups 7 days)
#                        then offsite; `deploy/faufil update` calls it once migrations pass
#   backup.sh restore F [--files]
#                        replaces the database with backup F (no confirmation: it is asked
#                        by `deploy/faufil restore`), keeping the old one as faufil_before_restore;
#                        --files also replaces the uploaded files with the F.uploads folder
#                        that `fetch` brought back. Code 1: nothing changed; code 4: the
#                        database changed but a later step failed
#   backup.sh undo-restore
#                        puts faufil_before_restore back in service, and keeps the restored
#                        database under that name (same codes as restore)
#   backup.sh offsite    offsite copies (restic snapshots), most recent last
#   backup.sh fetch ID   brings offsite copy ID (or `latest`) back next to the local
#                        backups: faufil-<date>.dump and its files in faufil-<date>.uploads/
#
# Same idea as infra/k8s/backup/pg-backup.sh and pg-restore.sh (cloud tier): `pg_dump -Fc`
# and a restore wrapped in timescaledb_pre_restore()/post_restore(). The difference: the
# backup goes to a local volume first, restic is an optional offsite copy.
#
# The uploaded files (photos, logos, attachments, linked layers) only go to the offsite
# copy, in the same snapshot as the dump: they share its retention, and restic stores a
# file that did not change only once. A local copy would sit on the same disk as the files.
#
# bash and `pipefail` are not a style choice: see the cloud tier's pg-backup.sh.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
# The `uploads` volume, mounted read-write: `restore --files` writes to it.
UPLOADS_DIR="${UPLOADS_DIR:-/uploads}"
FILES_SUFFIX=".uploads"
OFFSITE_HOST="faufil-self-hosted"
BACKUP_HOUR_UTC="${BACKUP_HOUR_UTC:-3}"
KEEP_DAILY="${KEEP_DAILY:-7}"
KEEP_WEEKLY="${KEEP_WEEKLY:-4}"
# Backups taken before an update's migrations, whatever the number of backups that day.
KEEP_UPDATE_DAYS="${KEEP_UPDATE_DAYS:-7}"
UPDATE_SUFFIX="-update"
# Exit of `run`: local dump written but offsite copy failed (1 = no dump).
EXIT_OFFSITE_FAILED=3

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [backup] $*"; }

# Folder of the uploaded files that `fetch` brought back with dump $1.
files_dir_of() { echo "${1%.dump}$FILES_SUFFIX"; }

# Local backups, most recent first. The name holds the date: faufil-20261220T030000Z.dump,
# or faufil-20261220T030000Z-update.dump for the one `deploy/faufil update` takes.
dumps() {
	local f
	for f in "$BACKUP_DIR"/faufil-*.dump; do
		[ -e "$f" ] && echo "$f"
	done | sort -r
}

# Days since 1970-01-01 of a YYYYMMDD day, in pure arithmetic: same result with GNU `date`
# and BSD/macOS `date` (the test runs on both). H. Hinnant's days_from_civil algorithm.
days_of() {
	local y=$((10#${1:0:4})) m=$((10#${1:4:2})) d=$((10#${1:6:2}))
	[ "$m" -le 2 ] && y=$((y - 1))
	local era=$((y / 400))
	local yoe=$((y - era * 400))
	local mp=$(((m + 9) % 12))
	local doy=$(((153 * mp + 2) / 5 + d - 1))
	local doe=$((yoe * 365 + yoe / 4 - yoe / 100 + doy))
	echo $((era * 146097 + doe - 719468))
}

# Week number (Monday to Sunday) of a YYYYMMDD day. 1970-01-01 was a Thursday, hence the +3
# so that the week changes on Monday.
week_of() {
	echo $((($(days_of "$1") + 3) / 7))
}

# Today in days since 1970-01-01 (UTC); a test can set TODAY to a YYYYMMDD day.
today_days() {
	if [ -n "${TODAY:-}" ]; then days_of "$TODAY"; else echo $(($(date -u +%s) / 86400)); fi
}

# Retention: the most recent backup of each of the last KEEP_DAILY days, plus the most
# recent of each of the last KEEP_WEEKLY ISO weeks. An on-demand backup on the same day
# thus replaces that day's previous one once the new one is written, never before. A backup
# taken by `update` also stays KEEP_UPDATE_DAYS full days, so a second backup the same day
# never takes away the one to roll back to.
prune() {
	local f base day week days="" weeks="" nd=0 nw=0 keep today
	today="$(today_days)"
	while IFS= read -r f; do
		[ -n "$f" ] || continue
		base="${f##*/faufil-}"
		day="${base%%T*}"
		week="$(week_of "$day")"
		keep=0
		case " $days " in *" $day "*) ;; *)
			if [ "$nd" -lt "$KEEP_DAILY" ]; then keep=1; fi
			days="$days $day"
			nd=$((nd + 1))
			;;
		esac
		case " $weeks " in *" $week "*) ;; *)
			if [ "$nw" -lt "$KEEP_WEEKLY" ]; then keep=1; fi
			weeks="$weeks $week"
			nw=$((nw + 1))
			;;
		esac
		case "$f" in *"$UPDATE_SUFFIX.dump")
			if [ $((today - $(days_of "$day"))) -le "$KEEP_UPDATE_DAYS" ]; then keep=1; fi
			;;
		esac
		if [ "$keep" -eq 0 ]; then
			rm -rf -- "$f" "$(files_dir_of "$f")"
			log "supprimée (hors rétention) : ${f##*/}"
		fi
	done < <(dumps)
}

ping_heartbeat() {
	# Same contract as pg-backup.sh: a failed ping never fails a successful backup.
	if [ -n "${UPTIME_PUSH_BACKUP:-}" ] && command -v curl >/dev/null 2>&1; then
		curl -fsS -m 10 "$UPTIME_PUSH_BACKUP" >/dev/null 2>&1 \
			&& log "heartbeat faufil-backup envoyé" \
			|| log "heartbeat faufil-backup : échec du ping (la sauvegarde elle-même est bonne)"
	fi
}

# Update backups carry their own tag: restic groups by host and tags, so they form their
# own group and the daily rotation never thins them out.
offsite_tag() {
	case "$1" in *"$UPDATE_SUFFIX.dump") echo faufil-pg-update ;; *) echo faufil-pg ;; esac
}

# Explicit `|| return 1`: called from an `if`, where `set -e` does not apply, a failed
# restic command would otherwise go unnoticed.
copy_offsite() {
	[ -n "${RESTIC_REPOSITORY:-}" ] || return 0
	local file="$1"
	if ! restic cat config >/dev/null 2>&1; then
		log "dépôt restic absent, initialisation"
		restic init || return 1
	fi
	local paths=("$file")
	[ -d "$UPLOADS_DIR" ] && paths+=("$UPLOADS_DIR")
	restic backup "${paths[@]}" --tag "$(offsite_tag "$file")" --host "$OFFSITE_HOST" || return 1
	log "copie externe ok"
}

forget_offsite() {
	[ -n "${RESTIC_REPOSITORY:-}" ] || return 0
	# --group-by host,tags: each copy has its own dated file name, and restic groups
	# by host and paths by default, so every copy was its own group and none was removed.
	# The destination must allow removal; if it refuses, the caller returns EXIT_OFFSITE_FAILED.
	restic forget --tag faufil-pg --group-by host,tags --keep-daily "$KEEP_DAILY" --keep-weekly "$KEEP_WEEKLY" --prune || return 1
	# --keep-within counts from the group's latest copy, so the last update's copy stays too.
	restic forget --tag faufil-pg-update --group-by host,tags --keep-within "${KEEP_UPDATE_DAYS}d" --prune || return 1
	log "rétention de la copie externe appliquée"
}

run() {
	local suffix="" retain=1
	case "${1:-}" in
	'') ;;
	--update) suffix="$UPDATE_SUFFIX" retain=0 ;;
	*) echo "usage: backup.sh run [--update]" >&2; return 2 ;;
	esac
	mkdir -p "$BACKUP_DIR"
	local ts file
	ts="$(date -u +%Y%m%dT%H%M%SZ)"
	file="$BACKUP_DIR/faufil-$ts$suffix.dump"
	# Two backups in the same second would share a name: wait for the next one.
	while [ -e "$file" ]; do
		sleep 1
		ts="$(date -u +%Y%m%dT%H%M%SZ)"
		file="$BACKUP_DIR/faufil-$ts$suffix.dump"
	done
	# Written under a temporary name then renamed: an interruption never leaves a truncated
	# file that would look like a backup.
	if ! pg_dump -Fc --no-owner --no-privileges >"$file.partial"; then
		rm -f -- "$file.partial"
		log "ÉCHEC : pg_dump a échoué, aucune sauvegarde écrite"
		return 1
	fi
	if [ ! -s "$file.partial" ]; then
		rm -f -- "$file.partial"
		log "ÉCHEC : sauvegarde vide, rejetée"
		return 1
	fi
	mv -- "$file.partial" "$file"
	log "sauvegarde écrite : ${file##*/} ($(du -h "$file" | cut -f1))"
	[ "$retain" -eq 0 ] || prune
	if ! copy_offsite "$file" || { [ "$retain" -eq 1 ] && ! forget_offsite; }; then
		log "ÉCHEC : la copie externe (restic) a échoué ; la sauvegarde locale est bonne"
		# Distinct code: `deploy/faufil update` carries on (the local dump exists), whereas a
		# failed dump (code 1) cancels it.
		return "$EXIT_OFFSITE_FAILED"
	fi
	ping_heartbeat
}

# Retention, local then offsite. Called by `deploy/faufil update` once its migrations pass.
retain() {
	prune
	if ! forget_offsite; then
		log "ÉCHEC : la rétention de la copie externe (restic) a échoué"
		return "$EXIT_OFFSITE_FAILED"
	fi
}

# One line per backup: name, size, then what it is. `deploy/faufil restore` reads the name
# at the start of the line and "avec fichiers" at the end.
list() {
	local f line
	while IFS= read -r f; do
		[ -n "$f" ] || continue
		line="${f##*/}  $(du -h "$f" | cut -f1)"
		case "$f" in *"$UPDATE_SUFFIX.dump") line="$line  avant mise à jour" ;; esac
		[ -d "$(files_dir_of "$f")" ] && line="$line  avec fichiers"
		echo "$line"
	done < <(dumps)
}

need_offsite() {
	[ -n "${RESTIC_REPOSITORY:-}" ] && return 0
	log "aucune copie externe : RESTIC_REPOSITORY est vide (voir deploy/.env)"
	return 1
}

offsite() {
	need_offsite || return 1
	restic snapshots --host "$OFFSITE_HOST" --compact
}

# Restored under a temporary folder of the backup volume, then moved: the files in service
# are never touched here, `restore --files` replaces them after a confirmation.
fetch() {
	local id="${1:?usage: backup.sh fetch <copie|latest> (voir : backup.sh offsite)}"
	need_offsite || return 1
	local tmp="$BACKUP_DIR/.fetch" found name
	rm -rf -- "$tmp"
	mkdir -p "$tmp"
	if ! restic restore "$id" --host "$OFFSITE_HOST" --target "$tmp"; then
		rm -rf -- "$tmp"
		log "ÉCHEC : impossible de rapatrier la copie externe $id"
		return 1
	fi
	found="$(find "$tmp$BACKUP_DIR" -maxdepth 1 -name 'faufil-*.dump' 2>/dev/null)"
	if [ -z "$found" ] || [ "$(wc -l <<<"$found")" -ne 1 ]; then
		rm -rf -- "$tmp"
		log "ÉCHEC : la copie externe $id ne contient pas une sauvegarde de la base"
		return 1
	fi
	name="${found##*/}"
	mv -f -- "$found" "$BACKUP_DIR/$name"
	rm -rf -- "$(files_dir_of "$BACKUP_DIR/$name")"
	local what="base seule (copie faite avant que les fichiers y soient ajoutés)"
	if [ -d "$tmp$UPLOADS_DIR" ]; then
		mv -- "$tmp$UPLOADS_DIR" "$(files_dir_of "$BACKUP_DIR/$name")"
		what="base et fichiers"
	fi
	rm -rf -- "$tmp"
	log "copie externe rapatriée : $name ($what)"
	log "pour la restaurer : ./deploy/faufil restore $name"
}

# Replaces the files in service by $1. Copied first into a folder of the same volume, so
# a failed copy leaves the current files whole; then the old files go and the new ones
# move in (a rename, on the same volume). $1 stays: a failure past the copy can be retried.
restore_files() {
	local src="$1" stage="$UPLOADS_DIR/.faufil-restore"
	rm -rf -- "$stage"
	mkdir -p "$stage"
	if ! cp -a "$src/." "$stage/"; then
		rm -rf -- "$stage"
		log "ÉCHEC : copie des fichiers impossible, les fichiers en service n'ont pas changé"
		return 1
	fi
	if ! find "$UPLOADS_DIR" -mindepth 1 -maxdepth 1 ! -name .faufil-restore -exec rm -rf -- {} + \
		|| ! find "$stage" -mindepth 1 -maxdepth 1 -exec mv -- {} "$UPLOADS_DIR/" \; \
		|| ! rmdir -- "$stage"; then
		log "ÉCHEC : fichiers restaurés en partie. La base est restaurée ; relancez la restauration, ${src##*/} est gardé"
		return 1
	fi
	log "fichiers restaurés depuis ${src##*/}"
}

# SQL literal and identifier of a database name, for the queries below. `restore` only
# accepts letters, digits and underscores in it, so nothing needs escaping.
sql_lit() { printf "'%s'" "$1"; }
sql_id() { printf '"%s"' "$1"; }

db_exists() {
	[ "$(psql -d postgres -tAX -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pg_database WHERE datname = $(sql_lit "$1");")" = 1 ]
}

# Renames database $1 to $2. Every connection to $1 is closed first, TimescaleDB's job
# scheduler included: it reconnects on its own, hence a few attempts.
rename_db() {
	local try
	for ((try = 1; try <= ${RENAME_TRIES:-10}; try++)); do
		psql -d postgres -qtAX -c "SELECT pg_terminate_backend(pid, 5000) FROM pg_stat_activity WHERE datname = $(sql_lit "$1") AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
		psql -d postgres -qX -v ON_ERROR_STOP=1 -c "ALTER DATABASE $(sql_id "$1") RENAME TO $(sql_id "$2");" 2>/dev/null && return 0
		sleep 1
	done
	log "ÉCHEC : impossible de renommer la base $1 en $2 (connexions ouvertes ?)"
	return 1
}

drop_db() {
	psql -d postgres -qX -v ON_ERROR_STOP=1 -c "SET client_min_messages = warning;" \
		-c "DROP DATABASE IF EXISTS $(sql_id "$1") WITH (FORCE);"
}

# Exit of `restore` once the database in service has changed but something after it failed
# (1 = nothing changed). `deploy/faufil restore` only restarts the services on code 1.
EXIT_RESTORE_PARTIAL=4

# Replaces the database. The backup goes into a new database, <base>_restore, while
# the one in service stays as it is: a truncated or unreadable backup, or a full disk,
# leaves it untouched. Only once pg_restore has succeeded are the names swapped: the old one
# becomes <base>_before_restore, kept until the next restore, which deletes it first.
# As in pg-restore.sh: without timescaledb_pre_restore() and post_restore(), the hypertables
# (positions) are restored incorrectly.
restore() {
	local name="${1:?usage: backup.sh restore <fichier> [--files]}"
	local file="$BACKUP_DIR/${name##*/}" files=""
	[ -s "$file" ] || { log "sauvegarde introuvable : ${name##*/} (voir : backup.sh list)"; return 1; }
	case "${2:-}" in
	'') ;;
	--files)
		files="$(files_dir_of "$file")"
		[ -d "$files" ] || { log "pas de fichiers rapatriés pour ${file##*/} (voir : backup.sh fetch)"; return 1; }
		;;
	*) echo "usage: backup.sh restore <fichier> [--files]" >&2; return 2 ;;
	esac
	local db="${PGDATABASE:-faufil}"
	case "$db" in *[!A-Za-z0-9_]* | '') log "nom de base refusé : $db (lettres, chiffres et _ seulement)"; return 1 ;; esac
	local new="${db}_restore" before="${db}_before_restore"
	log "restauration de ${file##*/} dans une base neuve, $new ; la base $db reste en place"
	# The previous restore's old database, and what an interrupted restore left behind.
	# Explicit `|| return 1`: under `set -e` a failure here would exit with psql's code (2 or
	# 3), which `deploy/faufil` reads as "the database changed" and keeps the API stopped.
	drop_db "$before" || { log "ÉCHEC : la base $before n'a pas pu être supprimée. La base $db n'a pas changé."; return 1; }
	drop_db "$new" || { log "ÉCHEC : la base $new n'a pas pu être supprimée. La base $db n'a pas changé."; return 1; }
	psql -d postgres -qX -v ON_ERROR_STOP=1 -c "CREATE DATABASE $(sql_id "$new");" ||
		{ log "ÉCHEC : la base $new n'a pas pu être créée. La base $db n'a pas changé."; return 1; }
	# pg_restore carries on after an object error (some are harmless) but exits non-zero:
	# keep that code instead of swallowing it, so a broken database is never put in service.
	local rc=0
	psql -d "$new" -qX -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS timescaledb;" \
		-c "SELECT timescaledb_pre_restore();" >/dev/null || rc=$?
	if [ "$rc" -eq 0 ]; then
		pg_restore --no-owner --no-privileges --dbname "$new" "$file" || rc=$?
		psql -d "$new" -qX -v ON_ERROR_STOP=1 -c "SELECT timescaledb_post_restore();" >/dev/null || rc=$((rc ? rc : 1))
	fi
	if [ "$rc" -ne 0 ]; then
		drop_db "$new" || log "la base $new n'a pas pu être supprimée : la prochaine restauration le fera"
		log "ÉCHEC : la sauvegarde ${file##*/} n'a pas pu être lue en entier (code $rc). La base $db n'a pas changé."
		return 1
	fi
	if db_exists "$db"; then
		if ! rename_db "$db" "$before"; then
			drop_db "$new" || true
			log "ÉCHEC : la base $db n'a pas changé."
			return 1
		fi
	else
		before=""
	fi
	if ! rename_db "$new" "$db"; then
		if [ -n "$before" ] && rename_db "$before" "$db"; then
			drop_db "$new" || true
			log "ÉCHEC : la base $db n'a pas changé."
			return 1
		fi
		local where="La sauvegarde restaurée est dans $new"
		[ -z "$before" ] || where="$where, l'ancienne base dans $before"
		log "ÉCHEC : il n'y a plus de base $db. $where."
		return "$EXIT_RESTORE_PARTIAL"
	fi
	if [ -n "$before" ]; then
		log "restauration de la base terminée ; l'ancienne base est gardée sous le nom $before"
	else
		log "restauration de la base terminée"
	fi
	[ -z "$files" ] || restore_files "$files" || return "$EXIT_RESTORE_PARTIAL"
}

# Swaps the database in service and <base>_before_restore: the one a restore
# replaced goes back in service, the restored one keeps the other name, so a second undo
# puts it back. Code 1: nothing changed.
undo_restore() {
	local db="${PGDATABASE:-faufil}"
	case "$db" in *[!A-Za-z0-9_]* | '') log "nom de base refusé : $db (lettres, chiffres et _ seulement)"; return 1 ;; esac
	local before="${db}_before_restore" swap="${db}_restore"
	db_exists "$before" || { log "aucune base $before : rien à annuler"; return 1; }
	db_exists "$db" || { log "aucune base $db en service"; return 1; }
	drop_db "$swap" || { log "ÉCHEC : la base $swap n'a pas pu être supprimée. La base $db n'a pas changé."; return 1; }
	rename_db "$db" "$swap" || { log "ÉCHEC : la base $db n'a pas changé."; return 1; }
	if ! rename_db "$before" "$db"; then
		rename_db "$swap" "$db" && { log "ÉCHEC : la base $db n'a pas changé."; return 1; }
		log "ÉCHEC : il n'y a plus de base $db. Celle qui était en service est dans $swap, l'ancienne dans $before."
		return "$EXIT_RESTORE_PARTIAL"
	fi
	if ! rename_db "$swap" "$before"; then
		log "ÉCHEC : la base d'avant est en service, mais celle qu'elle remplace est restée sous le nom $swap."
		return "$EXIT_RESTORE_PARTIAL"
	fi
	log "la base d'avant la restauration est de nouveau en service ; l'autre est gardée sous le nom $before"
}

seconds_until_next_run() {
	# Seconds since the Unix epoch fall exactly on midnight UTC every 86400 s.
	local wait=$((BACKUP_HOUR_UTC * 3600 - $(date -u +%s) % 86400))
	[ "$wait" -gt 0 ] || wait=$((wait + 86400))
	echo "$wait"
}

loop() {
	log "planifié chaque jour à $(printf '%02d' "$BACKUP_HOUR_UTC"):00 UTC"
	while true; do
		sleep "$(seconds_until_next_run)"
		# A failure is logged and does not stop the loop: the next night tries again.
		run || log "la sauvegarde de cette nuit a échoué, nouvel essai demain"
	done
}

main() {
	case "${1:-}" in
	loop) loop ;;
	run) run "${2:-}" ;;
	list) list ;;
	prune) retain ;;
	restore) restore "${2:-}" "${3:-}" ;;
	undo-restore) undo_restore ;;
	offsite) offsite ;;
	fetch) fetch "${2:-}" ;;
	*)
		echo "usage: backup.sh loop|run [--update]|list|prune|restore <fichier> [--files]|undo-restore|offsite|fetch <copie>" >&2
		return 2
		;;
	esac
}

# Sourced by a test: run nothing.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
