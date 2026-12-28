#!/usr/bin/env bash
# Essai local d'Umami avec les images épinglées dans infra/k8s/umami.yaml.
# À relancer à chaque montée de version d'Umami ou de sa base. Vérifie que :
#   0. avec la clé de double authentification, GET /api/2fa/status répond
#      isConfigured: true, et qu'un site créé par l'API garde l'identifiant choisi ;
#   1. un POST /api/send portant un X-Forwarded-For public crée une page vue, et qu'un
#      pg_dump de la base ne contient pas cette adresse ;
#   2. la purge de umami.yaml efface une ligne de 14 mois de event_data, website_event et
#      session, et garde une ligne de 12 mois ;
#   3. les données survivent à la recréation du conteneur PostgreSQL (volume monté sur
#      /var/lib/postgresql).
# Demande Docker, curl et node (pour lire le YAML). Ne touche à aucun cluster.
set -euo pipefail

cd "$(dirname "$0")/.."
manifest=infra/k8s/umami.yaml
yaml_module=$(node -e "console.log(require.resolve('yaml'))" 2>/dev/null ||
	find node_modules/.pnpm -path '*/yaml@2*/node_modules/yaml/dist/index.js' | head -1)

read_manifest() {
	node -e "
		const Y = require('$yaml_module')
		const docs = Y.parseAllDocuments(require('fs').readFileSync('$manifest', 'utf8')).map((d) => d.toJS())
		const find = (kind, name) => docs.find((d) => d && d.kind === kind && d.metadata.name === name)
		const pod = (kind, name) => {
			const o = find(kind, name)
			return (o.spec.jobTemplate ? o.spec.jobTemplate.spec : o.spec).template.spec.containers[0]
		}
		const what = process.argv[1]
		if (what === 'umami-image') console.log(pod('Deployment', 'umami').image)
		if (what === 'postgres-image') console.log(pod('Deployment', 'umami-postgres').image)
		if (what === 'purge-sql') {
			const script = pod('CronJob', 'purge-umami-events').args[0]
			console.log(script.split('\n').slice(1, -2).join('\n'))
		}
		if (what === 'umami-env') {
			for (const e of pod('Deployment', 'umami').env) if (e.value !== undefined && e.name !== 'DATABASE_URL') console.log(e.name + '=' + e.value)
		}
	" "$1"
}

umami_image=$(read_manifest umami-image)
postgres_image=$(read_manifest postgres-image)
purge_sql=$(read_manifest purge-sql)

run_id="umami-check-$$"
net="$run_id"
volume="$run_id-data"
db="$run_id-db"
app="$run_id-app"
port=${UMAMI_CHECK_PORT:-3999}
password=$(openssl rand -hex 12)
public_ip=203.0.113.77 # TEST-NET-3, adresse publique de documentation

cleanup() {
	docker rm -f "$app" "$db" >/dev/null 2>&1 || true
	docker volume rm "$volume" >/dev/null 2>&1 || true
	docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
	echo "ÉCHEC : $*" >&2
	exit 1
}

start_db() {
	docker run -d --name "$db" --network "$net" \
		-e POSTGRES_USER=umami -e POSTGRES_DB=umami -e POSTGRES_PASSWORD="$password" \
		-v "$volume:/var/lib/postgresql" "$postgres_image" >/dev/null
	for _ in $(seq 60); do
		docker exec "$db" pg_isready -U umami -d umami >/dev/null 2>&1 && return
		sleep 1
	done
	fail "PostgreSQL ne répond pas"
}

sql() {
	docker exec -i "$db" psql -U umami -d umami -v ON_ERROR_STOP=1 -tA "$@"
}

docker network create "$net" >/dev/null
docker volume create "$volume" >/dev/null
start_db

env_args=()
while IFS= read -r line; do env_args+=(-e "$line"); done < <(read_manifest umami-env)
docker run -d --name "$app" --network "$net" -p "127.0.0.1:$port:3000" --user 1001:1001 \
	-e DATABASE_URL="postgresql://umami:$password@$db:5432/umami" \
	-e APP_SECRET="$(openssl rand -hex 32)" -e TWO_FACTOR_ENCRYPTION_KEY="$(openssl rand -hex 32)" \
	"${env_args[@]}" "$umami_image" >/dev/null

for i in $(seq 120); do
	curl -sf "http://127.0.0.1:$port/api/heartbeat" >/dev/null && break
	[ "$i" = 120 ] && { docker logs "$app" | tail -20; fail "Umami ne répond pas"; }
	sleep 2
done
echo "Umami répond sur /api/heartbeat"

token=$(curl -sf "http://127.0.0.1:$port/api/auth/login" -H 'Content-Type: application/json' \
	-d '{"username":"admin","password":"umami"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

# 0. Double authentification activable, site créé avec un identifiant choisi.
configured=$(curl -sf "http://127.0.0.1:$port/api/2fa/status" -H "Authorization: Bearer $token" |
	node -pe 'JSON.parse(require("fs").readFileSync(0)).isConfigured')
[ "$configured" = true ] || fail "double authentification : isConfigured vaut $configured"
echo "Double authentification activable (isConfigured: true)"
chosen_id=21380000-0000-4000-8000-000000002138
website=$(curl -sf "http://127.0.0.1:$port/api/websites" -H 'Content-Type: application/json' \
	-H "Authorization: Bearer $token" \
	-d "{\"id\":\"$chosen_id\",\"name\":\"essai\",\"domain\":\"faufil.app\"}" |
	node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
[ "$website" = "$chosen_id" ] || fail "site créé avec l'identifiant $website au lieu de $chosen_id"
echo "Site créé avec l'identifiant choisi"

# 1. Page vue avec une adresse publique dans X-Forwarded-For.
curl -sf "http://127.0.0.1:$port/api/send" -H 'Content-Type: application/json' \
	-H "X-Forwarded-For: $public_ip" \
	-H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' \
	-d "{\"type\":\"event\",\"payload\":{\"website\":\"$website\",\"hostname\":\"faufil.app\",\"url\":\"/operations\",\"title\":\"Opérations\",\"language\":\"fr-FR\",\"screen\":\"1920x1080\"}}" >/dev/null
views=$(sql -c "SELECT count(*) FROM website_event WHERE website_id = '$website' AND event_type = 1")
[ "$views" = 1 ] || fail "attendu 1 page vue, trouvé $views"
echo "Page vue enregistrée"
if docker exec "$db" pg_dump -U umami -d umami | grep -q "$public_ip"; then
	fail "l'adresse $public_ip est dans le pg_dump"
fi
echo "L'adresse IP n'est pas dans le pg_dump"

# 2. Purge : une ligne de 14 mois et une de 12 mois dans chaque table.
sql <<SQL
INSERT INTO session (session_id, website_id, created_at) VALUES
	('00000000-0000-4000-8000-000000000014', '$website', now() - interval '14 months'),
	('00000000-0000-4000-8000-000000000012', '$website', now() - interval '12 months');
INSERT INTO website_event (event_id, website_id, session_id, visit_id, url_path, created_at) VALUES
	('00000000-0000-4000-9000-000000000014', '$website', '00000000-0000-4000-8000-000000000014',
	 '00000000-0000-4000-a000-000000000014', '/ancienne', now() - interval '14 months'),
	('00000000-0000-4000-9000-000000000012', '$website', '00000000-0000-4000-8000-000000000012',
	 '00000000-0000-4000-a000-000000000012', '/recente', now() - interval '12 months');
INSERT INTO event_data (event_data_id, website_id, website_event_id, data_key, string_value, data_type, created_at) VALUES
	('00000000-0000-4000-b000-000000000014', '$website', '00000000-0000-4000-9000-000000000014', 'k', 'v', 1, now() - interval '14 months'),
	('00000000-0000-4000-b000-000000000012', '$website', '00000000-0000-4000-9000-000000000012', 'k', 'v', 1, now() - interval '12 months');
SQL
docker exec -i -e PGUSER=umami -e PGDATABASE=umami "$db" \
	psql -v ON_ERROR_STOP=1 --single-transaction <<<"$purge_sql"
for table in session website_event event_data; do
	left=$(sql -c "SELECT count(*) FROM $table WHERE created_at < now() - interval '13 months'")
	kept=$(sql -c "SELECT count(*) FROM $table WHERE created_at BETWEEN now() - interval '13 months' AND now() - interval '11 months'")
	[ "$left" = 0 ] || fail "$table garde $left ligne(s) de plus de 13 mois"
	[ "$kept" = 1 ] || fail "$table : la ligne de 12 mois a disparu"
done
echo "Purge : lignes de 14 mois effacées, lignes de 12 mois gardées"

# 3. Recréation du conteneur PostgreSQL sur le même volume.
before=$(sql -c "SELECT count(*) FROM website_event")
docker rm -f "$db" >/dev/null
start_db
after=$(sql -c "SELECT count(*) FROM website_event")
[ "$before" = "$after" ] || fail "après recréation : $after événement(s) au lieu de $before"
echo "Données intactes après recréation du conteneur PostgreSQL ($after événements)"

echo "OK"
