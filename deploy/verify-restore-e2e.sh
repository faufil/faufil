#!/usr/bin/env bash
# End-to-end check of a restart on a new server, with the real deploy/compose.yml
# and a local restic repository:
#   1. an instance with an account and a profile photo;
#   2. `./deploy/faufil backup`: the dump and the uploaded files go to the restic repository;
#   3. a cut backup is refused: error, database in service untouched, services back up;
#   4. every volume of the instance is deleted (database, files, local backups);
#   5. `./deploy/faufil fetch` lists the copies and brings back the latest one;
#   6. `./deploy/faufil restore` puts back the database and the files, and keeps the database
#      it replaced under the name faufil_before_restore;
#   7. the account signs in again and its photo is served, byte for byte; the hypertables
#      (positions) are the same as before.
#
# Isolated like deploy/verify-e2e.sh: `faufil-verify-restore` Compose project, temporary
# environment file, ports 18080/18443. The restic repository is a Docker volume outside
# the project, so that deleting the instance's volumes leaves it, as an external storage
# would. Cleans up on exit.
#
#   ./deploy/verify-restore-e2e.sh      builds the images (several minutes the first time)
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT="faufil-verify-restore"
RESTIC_VOLUME="$PROJECT-restic"
HTTP_PORT="${FAUFIL_VERIFY_HTTP_PORT:-18080}"
HTTPS_PORT="${FAUFIL_VERIFY_HTTPS_PORT:-18443}"
WORK="$(mktemp -d)"

export FAUFIL_PROJECT="$PROJECT" FAUFIL_ENV_FILE="$WORK/.env" FAUFIL_COMPOSE_OVERRIDE="$WORK/override.yml" FAUFIL_YES=1
faufil() { "$DEPLOY_DIR/faufil" "$@"; }
compose() {
	docker compose --project-name "$PROJECT" --env-file "$WORK/.env" \
		-f "$DEPLOY_DIR/compose.yml" -f "$WORK/override.yml" "$@"
}

cleanup() {
	status=$?
	if [ "$status" -ne 0 ]; then
		echo "==> Échec : état et journaux des services" >&2
		compose ps --all >&2 || true
		compose logs --tail 60 >&2 || true
	fi
	compose down --volumes --remove-orphans >/dev/null 2>&1 || true
	docker volume rm "$RESTIC_VOLUME" >/dev/null 2>&1 || true
	rm -rf "$WORK"
	exit "$status"
}
trap cleanup EXIT

secret() { openssl rand -hex 16; }
setup_token="$(secret)"
cat >"$WORK/.env" <<EOF
FAUFIL_SETUP_TOKEN=$setup_token
FAUFIL_DOMAIN=localhost
ACME_EMAIL=verify@localhost
SMTP_HOST=localhost
SMTP_PORT=587
SMTP_FROM=Faufil <verify@localhost>
BETTER_AUTH_SECRET=$(secret)$(secret)
POSTGRES_PASSWORD=$(secret)
MQTT_PASSWORD=$(secret)
RESTIC_REPOSITORY=/restic
RESTIC_PASSWORD=$(secret)
EOF

docker volume create "$RESTIC_VOLUME" >/dev/null
cat >"$WORK/override.yml" <<EOF
services:
  caddy:
    ports: !override
      - "${HTTP_PORT}:80"
      - "${HTTPS_PORT}:443"
  backup:
    volumes:
      - restic:/restic
volumes:
  restic:
    name: $RESTIC_VOLUME
    external: true
EOF

up() { GIT_SHA=verify compose up -d --build --wait --wait-timeout 600; }
curl_app() { curl -ksS --max-time 20 --resolve "$1.localhost:${HTTPS_PORT}:127.0.0.1" "${@:2}"; }
api="https://api.localhost:${HTTPS_PORT}"
origin="https://app.localhost"
email="restore@example.test"
password="restore-password"

sign_in() {
	rm -f "$WORK/cookies"
	curl_app api -f -o /dev/null -c "$WORK/cookies" -H 'content-type: application/json' -H "Origin: $origin" \
		-d "{\"email\":\"$email\",\"password\":\"$password\"}" "$api/api/auth/sign-in/email"
}
photo_sum() { curl_app api -f -b "$WORK/cookies" "$api$1" | shasum -a 256 | cut -d' ' -f1; }
sql() { compose exec -T postgres psql -U faufil -d "${2:-faufil}" -tAX -v ON_ERROR_STOP=1 -c "$1"; }
# Hypertables with their row count: restored without timescaledb_pre_restore(), they would
# come back as plain tables.
hypertables() {
	sql "SELECT string_agg(hypertable_name, ',' ORDER BY hypertable_name) FROM timescaledb_information.hypertables;"
	sql "SELECT count(*) FROM positions;"
}

echo "==> 1. Instance avec un compte et une photo"
up
curl_app api -f -o /dev/null -H 'content-type: application/json' \
	-d "{\"name\":\"Restore\",\"email\":\"$email\",\"password\":\"$password\",\"organizationName\":\"Restore\",\"organizationTag\":\"RESTORE\",\"setupToken\":\"$setup_token\"}" \
	"$api/trpc/setup.createFirstAdmin"
sign_in
# A 1x1 PNG; the API turns it into webp.
echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' \
	| openssl base64 -d -A >"$WORK/photo.png"
url="$(curl_app api -f -b "$WORK/cookies" -F "file=@$WORK/photo.png;type=image/png" "$api/api/uploads")"
path="/api/uploads/files/${url##*/api/uploads/files/}"
path="${path%%\"*}"
curl_app api -f -o /dev/null -b "$WORK/cookies" -H 'content-type: application/json' -H "Origin: $origin" \
	-d "{\"image\":\"https://api.localhost$path\"}" "$api/api/auth/update-user"
before="$(photo_sum "$path")"
echo "photo $path, sha256 $before"

echo "==> 2. Sauvegarde, copie externe comprise"
tables_before="$(hypertables)"
case "$tables_before" in *positions*) ;; *) echo "Pas d'hypertable positions : $tables_before" >&2; exit 1 ;; esac
faufil backup

echo "==> 3. Sauvegarde coupée en route : refusée, la base en service ne change pas"
listed="$(faufil backup --list)"
dump="$(head -1 <<<"$listed" | cut -d' ' -f1)"
cut_name="faufil-20000101T000000Z.dump"
compose run --rm -T --no-deps --entrypoint sh backup -c \
	"head -c \$((\$(wc -c </backups/$dump) / 2)) /backups/$dump >/backups/$cut_name"
if faufil restore "$cut_name"; then echo "Une sauvegarde coupée a été restaurée." >&2; exit 1; fi
compose run --rm -T --no-deps --entrypoint rm backup -f "/backups/$cut_name"
running="$(compose ps --status running --services)"
grep -qx api <<<"$running" || { echo "L'API n'a pas été relancée après l'échec : $running" >&2; exit 1; }
[ -z "$(sql "SELECT 1 FROM pg_database WHERE datname = 'faufil_restore';")" ] \
	|| { echo "La base faufil_restore est restée après l'échec." >&2; exit 1; }
up
sign_in
[ "$(photo_sum "$path")" = "$before" ] || { echo "La photo a changé après l'échec." >&2; exit 1; }
echo "échec signalé, compte et photo intacts, services relancés"

echo "==> 4. Serveur perdu : volumes de l'instance effacés"
compose down --volumes --remove-orphans
if docker volume ls --format '{{.Name}}' | grep -q "^${PROJECT}_"; then
	echo "Des volumes de l'instance restent." >&2; exit 1
fi

echo "==> 5. Copies externes, puis rapatriement de la dernière"
faufil fetch
faufil fetch latest
listed="$(faufil backup --list)"
echo "$listed"
name="$(grep '  avec fichiers$' <<<"$listed" | head -1 | cut -d' ' -f1)"
[ -n "$name" ] || { echo "Aucune sauvegarde rapatriée avec ses fichiers." >&2; exit 1; }

echo "==> 6. Restauration de $name, base et fichiers"
faufil restore "$name"
up
# The database created empty on the new server is the one replaced: it stays, by its new name.
[ "$(sql "SELECT 1 FROM pg_database WHERE datname = 'faufil_before_restore';")" = 1 ] \
	|| { echo "La base remplacée n'a pas été gardée sous le nom faufil_before_restore." >&2; exit 1; }
tables_after="$(hypertables)"
[ "$tables_before" = "$tables_after" ] \
	|| { echo "Hypertables différentes : $tables_before puis $tables_after" >&2; exit 1; }

echo "==> 7. Compte et photo retrouvés"
sign_in
after="$(photo_sum "$path")"
[ "$before" = "$after" ] || { echo "La photo restaurée diffère : $before puis $after" >&2; exit 1; }
session="$(curl_app api -f -b "$WORK/cookies" -H "Origin: $origin" "$api/api/auth/get-session")"
case "$session" in *"$path"*) ;; *) echo "Le compte ne pointe plus vers sa photo : $session" >&2; exit 1 ;; esac
echo "connexion ok, le compte pointe vers sa photo, sha256 $after"
echo "==> OK : base et fichiers rapatriés depuis restic et restaurés sur des volumes vides."
