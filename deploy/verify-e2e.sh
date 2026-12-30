#!/usr/bin/env bash
# End-to-end check of the install package ("Vérification" section).
#
# Starts the real deploy/compose.yml with FAUFIL_DOMAIN=localhost (Caddy then signs with its
# internal CA, without Let's Encrypt), waits for everything to be healthy, then checks
# behind Caddy:
#   - https://api.localhost/health answers;
#   - https://app.localhost/ serves the web app;
#   - the first-run flow works: setup.status is available on the empty instance,
#     setup.createFirstAdmin succeeds, then setup.status is closed.
# Finally, checks that the database survives a `down` followed by an `up`.
#
# Isolated from the rest: `faufil-verify` Compose project (never `faufil`, so neither the
# development stack nor a real instance on the same machine is touched), temporary
# environment file, ports 18080/18443 published instead of 80/443. Cleans up on exit.
#
#   ./deploy/verify-e2e.sh          builds the images (several minutes the first time)
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT="faufil-verify"
HTTP_PORT="${FAUFIL_VERIFY_HTTP_PORT:-18080}"
HTTPS_PORT="${FAUFIL_VERIFY_HTTPS_PORT:-18443}"
WORK="$(mktemp -d)"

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
EOF

# `!override` replaces the ports of compose.yml instead of adding to them.
cat >"$WORK/override.yml" <<EOF
services:
  caddy:
    ports: !override
      - "${HTTP_PORT}:80"
      - "${HTTPS_PORT}:443"
EOF

echo "==> Construction et démarrage (projet $PROJECT)"
GIT_SHA=verify compose up -d --build --wait --wait-timeout 600

echo "==> État des services"
compose ps --all

curl_app() { curl -ksS --max-time 20 --resolve "$1.localhost:${HTTPS_PORT}:127.0.0.1" "${@:2}"; }

echo "==> https://api.localhost/health"
curl_app api -f -o /dev/null -w '%{http_code}\n' "https://api.localhost:${HTTPS_PORT}/health"

echo "==> https://app.localhost/"
body="$(curl_app app -f "https://app.localhost:${HTTPS_PORT}/")"
case "$body" in
*"<div id=\"root\""* | *"<html"*) echo "200, page de Faufil Coordination servie" ;;
*) echo "Réponse inattendue de Faufil Coordination :" >&2; echo "$body" | head -c 500 >&2; exit 1 ;;
esac

echo "==> Assistant de premier lancement"
api="https://api.localhost:${HTTPS_PORT}/trpc"
expect_setup() {
	answer="$(curl_app api -f "$api/setup.status")"
	case "$answer" in
	*"\"available\":$1"*) echo "setup.status : available=$1" ;;
	*) echo "setup.status devait répondre available=$1 : $answer" >&2; exit 1 ;;
	esac
}
expect_setup true
curl_app api -f -o /dev/null -w '%{http_code}\n' -H 'content-type: application/json' \
	-d '{"name":"Verify","email":"verify@example.test","password":"verify-password","organizationName":"Verify","organizationTag":"VERIFY","setupToken":"'"$setup_token"'"}' \
	"$api/setup.createFirstAdmin"
expect_setup false

echo "==> La base survit à un down suivi d'un up"
sql() { compose exec -T postgres psql -U faufil -d faufil -v ON_ERROR_STOP=1 -tAc "$1"; }
sql "CREATE TABLE verify_persistence (n int); INSERT INTO verify_persistence VALUES (1489);"
compose down
GIT_SHA=verify compose up -d --wait --wait-timeout 600
[ "$(sql 'SELECT n FROM verify_persistence')" = 1489 ] \
	|| { echo "La donnée écrite avant le down a disparu." >&2; exit 1; }

echo "==> OK : Caddy, API saine, migrations, Faufil Coordination, premier compte et persistance de la base."
