#!/usr/bin/env bash
# Essai local du Traccar de l'instance avec les réglages et l'image de infra/k8s/traccar.yaml.
# À relancer à chaque montée de version de Traccar. Vérifie que :
#   1. traccar-database.sql se rejoue sans erreur et donne un compte sans droit particulier ;
#   2. Traccar démarre en lecture seule, sans root, et n'écoute qu'en TCP sur 5027 et 8082 ;
#   3. un message Teltonika simulé arrive à l'API (un faux serveur) en JSON, sur
#      /v1/readings, avec la clé dans Authorization ; un identifiant qui n'est pas un IMEI
#      n'est pas inscrit ;
#   4. la purge efface ce qui a plus de 24 heures, garde le reste, et un boîtier effacé est
#      réinscrit à son message suivant sans relancer Traccar ;
#   5. la vérification de traccar-heartbeat dit « silent » quand les boîtiers se taisent ;
#   6. Traccar n'ouvre aucune connexion ailleurs que vers l'API, Postgres et le DNS.
# Avec TRACCAR_CHECK_OUTAGE_MINUTES=10, ajoute : API arrêtée 10 minutes pendant que des
# positions arrivent d'un boîtier qui reste connecté, aucune perdue (environ 25 minutes en
# tout).
#
# TRACCAR_CHECK_FIXTURE=<fichier> écrit le JSON reçu par l'API (IMEI fictif).
# Demande Docker et node (pour lire le YAML et simuler le boîtier). Ne touche à aucun cluster.
set -euo pipefail

cd "$(dirname "$0")/.."
root=$PWD
manifest=infra/k8s/traccar.yaml
yaml_module=$(node -e "console.log(require.resolve('yaml'))" 2>/dev/null ||
	find node_modules/.pnpm -path '*/yaml@2*/node_modules/yaml/dist/index.js' | head -1)

read_manifest() {
	node -e "
		const Y = require('$yaml_module')
		const fs = require('fs')
		const docs = Y.parseAllDocuments(fs.readFileSync('$manifest', 'utf8')).map((d) => d.toJS())
		const find = (kind, name) => docs.find((d) => d && d.kind === kind && d.metadata.name === name)
		const pod = (kind, name) => {
			const o = find(kind, name)
			return (o.spec.jobTemplate ? o.spec.jobTemplate.spec : o.spec).template.spec
		}
		const heredoc = (script) => {
			const lines = script.split('\n')
			const start = lines.findIndex((l) => /<<'SQL'/.test(l)) + 1
			return lines.slice(start, lines.indexOf('SQL', start)).join('\n')
		}
		const what = process.argv[1]
		if (what === 'traccar-image') console.log(pod('Deployment', 'traccar').containers[0].image)
		if (what === 'traccar-args') console.log(pod('Deployment', 'traccar').containers[0].args.join(' '))
		if (what === 'traccar-xml') process.stdout.write(find('ConfigMap', 'traccar-config').data['traccar.xml'])
		if (what === 'reset-protocols') console.log(pod('Deployment', 'traccar').initContainers[0].args[0])
		if (what === 'purge-sql') console.log(heredoc(pod('CronJob', 'purge-traccar').containers[0].args[0]))
		if (what === 'heartbeat-sql') console.log(heredoc(pod('CronJob', 'traccar-heartbeat').initContainers[0].args[0]))
		if (what === 'postgres-image') {
			const pg = Y.parseAllDocuments(fs.readFileSync('infra/k8s/postgres.yaml', 'utf8')).map((d) => d.toJS())
			console.log(pg.find((d) => d && d.kind === 'StatefulSet').spec.template.spec.containers[0].image)
		}
	" "$1"
}

traccar_image=$(read_manifest traccar-image)
postgres_image=${TRACCAR_CHECK_POSTGRES_IMAGE:-$(read_manifest postgres-image)}
node_image=${TRACCAR_CHECK_NODE_IMAGE:-node:24-trixie-slim}
capture_image=${TRACCAR_CHECK_CAPTURE_IMAGE:-nicolaka/netshoot:v0.13}
outage_minutes=${TRACCAR_CHECK_OUTAGE_MINUTES:-0}

run_id="traccar-check-$$"
net="$run_id"
db="$run_id-db"
api="$run_id-api"
app="$run_id-app"
capture="$run_id-capture"
port=${TRACCAR_CHECK_PORT:-15027}
work=$(mktemp -d)
db_password=$(openssl rand -hex 16)
gps_key=$(openssl rand -hex 16)
imei=123456789012345 # IMEI fictif

cleanup() {
	docker rm -f "$capture" "$app" "$api" "$db" >/dev/null 2>&1 || true
	docker network rm "$net" >/dev/null 2>&1 || true
	rm -rf "$work"
}
trap cleanup EXIT

fail() {
	echo "ÉCHEC : $*" >&2
	docker logs "$app" 2>&1 | tail -30 >&2 || true
	exit 1
}

psql_admin() { docker exec -i "$db" psql -X -q -v ON_ERROR_STOP=1 -U navis -d navis "$@"; }
psql_traccar() {
	docker exec -i -e PGPASSWORD="$db_password" "$db" \
		psql -X -A -t -v ON_ERROR_STOP=1 -h 127.0.0.1 -U traccar -d traccar "$@"
}
received() { wc -l <"$work/data/received.jsonl" | tr -d ' '; }
wait_received() {
	local want=$1 budget=${2:-30}
	for _ in $(seq 1 "$budget"); do
		[ "$(received)" -ge "$want" ] && return 0
		sleep 1
	done
	return 1
}

# Simulateur Teltonika (codec 8) : poignée de main IMEI, puis un enregistrement AVL.
cat >"$work/teltonika.mjs" <<'JS'
import net from 'node:net'
const [host, port, imei, lat, lon] = process.argv.slice(2)
const crc16 = (buf) => { let c = 0; for (const b of buf) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1 } return c }
const record = Buffer.alloc(30)
let o = record.writeBigUInt64BE(BigInt(Date.now()), 0)
o = record.writeUInt8(0, o)
o = record.writeInt32BE(Math.round(Number(lon) * 1e7), o)
o = record.writeInt32BE(Math.round(Number(lat) * 1e7), o)
o = record.writeInt16BE(250, o)
o = record.writeInt16BE(90, o)
o = record.writeUInt8(9, o)
o = record.writeInt16BE(12, o)
const data = Buffer.concat([Buffer.from([0x08, 1]), record, Buffer.from([1])])
const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 4)
const crc = Buffer.alloc(4); crc.writeUInt32BE(crc16(data))
const id = Buffer.from(imei, 'ascii'); const len = Buffer.alloc(2); len.writeUInt16BE(id.length)
const sock = net.connect(Number(port), host, () => sock.write(Buffer.concat([len, id])))
let stage = 0
sock.on('data', (d) => {
	if (stage++ === 0) { if (d[0] !== 1) process.exit(2); sock.write(Buffer.concat([head, data, crc])) }
	else { sock.end(); process.exit(d.readUInt32BE(0) === 1 ? 0 : 3) }
})
sock.setTimeout(5000, () => process.exit(stage === 0 ? 2 : 4))
sock.on('error', () => process.exit(5))
JS
# Même boîtier, connexion gardée ouverte (« Open Link Timeout ») : <count> enregistrements, un
# toutes les <interval> secondes, puis la connexion reste ouverte jusqu'à l'arrêt du processus.
cat >"$work/teltonika-hold.mjs" <<'JS'
import net from 'node:net'
const [host, port, imei, count, interval] = process.argv.slice(2)
const crc16 = (buf) => { let c = 0; for (const b of buf) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1 } return c }
const avl = (n) => {
	const r = Buffer.alloc(30)
	let o = r.writeBigUInt64BE(BigInt(Date.now()), 0)
	o = r.writeUInt8(0, o)
	o = r.writeInt32BE(Math.round((2.4 + n / 100) * 1e7), o)
	o = r.writeInt32BE(Math.round((48.9 + n / 100) * 1e7), o)
	o = r.writeInt16BE(250, o); o = r.writeInt16BE(90, o); o = r.writeUInt8(9, o); r.writeInt16BE(12, o)
	const data = Buffer.concat([Buffer.from([0x08, 1]), r, Buffer.from([1])])
	const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 4)
	const crc = Buffer.alloc(4); crc.writeUInt32BE(crc16(data))
	return Buffer.concat([head, data, crc])
}
let sent = 0
const next = () => { sock.write(avl(++sent)); if (sent < Number(count)) setTimeout(next, Number(interval) * 1000) }
const id = Buffer.from(imei, 'ascii'); const len = Buffer.alloc(2); len.writeUInt16BE(id.length)
const sock = net.connect(Number(port), host, () => sock.write(Buffer.concat([len, id])))
let first = true
sock.on('data', () => { if (first) { first = false; next() } })
sock.on('close', () => process.exit(1))
JS
teltonika() { node "$work/teltonika.mjs" 127.0.0.1 "$port" "$@"; }
ip_of() { docker inspect -f "{{(index .NetworkSettings.Networks \"$net\").IPAddress}}" "$1"; }

# Faux serveur de l'API : garde chaque appel reçu, avec son en-tête Authorization.
cat >"$work/api.mjs" <<'JS'
import http from 'node:http'
import fs from 'node:fs'
http.createServer((req, res) => {
	let body = ''
	req.on('data', (c) => (body += c))
	req.on('end', () => {
		fs.appendFileSync('/data/received.jsonl', JSON.stringify({ url: req.url, method: req.method, authorization: req.headers.authorization, body: JSON.parse(body || 'null') }) + '\n')
		res.writeHead(200).end()
	})
}).listen(3000)
JS
mkdir -p "$work/data" && : >"$work/data/received.jsonl" && chmod -R 777 "$work/data"
read_manifest traccar-xml >"$work/traccar.xml"

docker network create "$net" >/dev/null
docker run -d --name "$db" --network "$net" --network-alias postgres \
	-e POSTGRES_USER=navis -e POSTGRES_DB=navis -e POSTGRES_PASSWORD="$(openssl rand -hex 12)" \
	"$postgres_image" >/dev/null
docker run -d --name "$api" --network "$net" --network-alias api \
	-v "$work/api.mjs":/api.mjs:ro -v "$work/data":/data "$node_image" node /api.mjs >/dev/null
for _ in $(seq 1 60); do
	docker exec "$db" pg_isready -h 127.0.0.1 -U navis >/dev/null 2>&1 && break
	sleep 2
done

echo "1. Compte et base traccar, deux fois"
for _ in 1 2; do
	{ printf '\\set pw %s\n' "$db_password"; cat infra/k8s/traccar-database.sql; } | psql_admin
done
[ "$(psql_admin -tAc "select rolsuper or rolcreatedb or rolcreaterole from pg_roles where rolname = 'traccar'")" = f ] ||
	fail "le compte traccar a des droits d'administration"

start_traccar() {
	psql_traccar -c "$(read_manifest reset-protocols)" >/dev/null
	docker rm -f "$app" >/dev/null 2>&1 || true
	# shellcheck disable=SC2046
	docker run -d --name "$app" --network "$net" --read-only --user 65534:65534 --cap-drop ALL \
		--security-opt no-new-privileges --memory 768m \
		--tmpfs /opt/traccar/data:uid=65534 --tmpfs /opt/traccar/logs:uid=65534 \
		--tmpfs /opt/traccar/media:uid=65534 --tmpfs /opt/traccar/override:uid=65534 \
		--tmpfs /tmp:uid=65534,exec \
		-v "$work/traccar.xml":/etc/traccar/traccar.xml:ro -p "127.0.0.1:$port:5027" \
		-e CONFIG_USE_ENVIRONMENT_VARIABLES=true -e DATABASE_PASSWORD="$db_password" \
		-e "FORWARD_HEADER=Authorization: Bearer $gps_key" -e JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=70 \
		"$traccar_image" $(read_manifest traccar-args) >/dev/null
	for _ in $(seq 1 90); do
		docker exec "$app" wget -q -T 5 -O /dev/null http://127.0.0.1:8082/api/health 2>/dev/null && return 0
		sleep 2
	done
	fail "Traccar ne répond pas sur /api/health"
}

echo "2. Démarrage (deux fois, la seconde relit tc_protocols) et ports ouverts"
start_traccar
start_traccar
docker run -d --name "$capture" --network "container:$app" "$capture_image" \
	tcpdump -U -n -i any -w /tmp/cap.pcap '(tcp[tcpflags] & tcp-syn != 0 and tcp[tcpflags] & tcp-ack == 0) or udp' >/dev/null
# Adresses permises : l'API (et sa nouvelle adresse si elle redémarre), Postgres, Traccar.
api_ip=$(ip_of "$api")
allowed="$api_ip|$(ip_of "$db")|$(ip_of "$app")|"
listening=$(docker exec "$app" netstat -ltun | awk 'NR > 2 && $4 !~ /^127\.0\.0\.11:/ { print $1, $4 }' | sort | tr '\n' ' ')
[ "$listening" = "tcp :::5027 tcp :::8082 " ] || fail "ports ouverts inattendus : $listening"

echo "3. Message Teltonika simulé"
sleep 2
teltonika "$imei" 48.8566 2.3522 || fail "Traccar n'a pas accusé réception du message"
wait_received 1 || fail "aucune position reçue par l'API"
node -e "
	const r = JSON.parse(require('fs').readFileSync('$work/data/received.jsonl', 'utf8').split('\n')[0])
	const ok = r.method === 'POST' && r.url === '/v1/readings' && r.authorization === 'Bearer $gps_key'
		&& r.body.device.uniqueId === '$imei' && r.body.position.latitude === 48.8566
		&& r.body.position.longitude === 2.3522 && r.body.position.fixTime
	if (!ok) { console.error(JSON.stringify(r, null, 2)); process.exit(1) }
" || fail "appel reçu inattendu"
if [ -n "${TRACCAR_CHECK_FIXTURE:-}" ]; then
	node -e "
		const r = JSON.parse(require('fs').readFileSync('$work/data/received.jsonl', 'utf8').split('\n')[0])
		r.authorization = 'Bearer <FAUFIL_GPS_KEY>'
		console.log(JSON.stringify(r, null, '\t'))
	" >"$root/$TRACCAR_CHECK_FIXTURE"
	echo "   JSON reçu écrit dans $TRACCAR_CHECK_FIXTURE"
fi
teltonika ABC123 48.8 2.3 && fail "un identifiant qui n'est pas un IMEI a été accepté"
[ "$(psql_traccar -c "select count(*) from tc_devices where uniqueid = 'ABC123'")" = 0 ] ||
	fail "un identifiant qui n'est pas un IMEI a été inscrit"

echo "4. Purge à 24 heures et réinscription"
device_id=$(psql_traccar -c "select id from tc_devices where uniqueid = '$imei'")
psql_traccar >/dev/null <<SQL
INSERT INTO tc_positions (protocol, deviceid, servertime, devicetime, fixtime, valid, latitude, longitude, altitude, speed, course, attributes)
	VALUES ('teltonika', $device_id, now() - interval '25 hours', now() - interval '25 hours', now() - interval '25 hours', true, 1, 1, 0, 0, 0, '{}');
INSERT INTO tc_devices (name, uniqueid, lastupdate, attributes) VALUES ('muet', '999999999999999', now() - interval '30 hours', '{}');
SQL
purge_sql=$(read_manifest purge-sql)
psql_traccar -v hours=24 <<<"$purge_sql" >/dev/null
[ "$(psql_traccar -c "select count(*) from tc_positions where servertime < now() - interval '24 hours'")" = 0 ] ||
	fail "une position de plus de 24 heures a survécu à la purge"
[ "$(psql_traccar -c "select count(*) from tc_positions where deviceid = $device_id")" = 1 ] ||
	fail "la purge a effacé une position récente"
[ "$(psql_traccar -c "select count(*) from tc_devices where uniqueid = '999999999999999'")" = 0 ] ||
	fail "un boîtier muet depuis 30 heures a survécu à la purge"
psql_traccar -c "update tc_positions set servertime = now() - interval '25 hours';
	update tc_devices set lastupdate = now() - interval '25 hours'" >/dev/null
psql_traccar -v hours=24 <<<"$purge_sql" >/dev/null
[ "$(psql_traccar -c "select count(*) from tc_devices")" = 0 ] || fail "le boîtier muet n'a pas été effacé"
teltonika "$imei" 48.86 2.36 || fail "le boîtier effacé n'est pas accepté à son message suivant"
wait_received 2 || fail "la position du boîtier effacé n'est pas arrivée à l'API"
[ "$(psql_traccar -c "select count(*) from tc_devices where uniqueid = '$imei'")" = 1 ] ||
	fail "le boîtier effacé n'a pas été réinscrit"
for _ in $(seq 1 10); do
	[ "$(psql_traccar -c "select count(*) from tc_positions")" = 1 ] && break
	sleep 1
done
[ "$(psql_traccar -c "select count(*) from tc_positions")" = 1 ] ||
	fail "la position du boîtier réinscrit n'est pas en base"

echo "5. Vérification des positions (traccar-heartbeat)"
heartbeat_sql=$(read_manifest heartbeat-sql)
heartbeat() { psql_traccar -v active=24 -v silence=65 <<<"$heartbeat_sql"; }
[ "$(heartbeat)" = ok ] || fail "positions récentes, la vérification devrait dire ok"
psql_traccar -c "update tc_positions set servertime = now() - interval '2 hours'" >/dev/null
[ "$(heartbeat)" = silent ] || fail "boîtiers muets depuis 2 heures, la vérification devrait dire silent"
psql_traccar -c "update tc_positions set servertime = now() - interval '25 hours'" >/dev/null
[ "$(heartbeat)" = ok ] || fail "aucun boîtier depuis 25 heures, la vérification devrait dire ok"

if [ "$outage_minutes" -gt 0 ]; then
	# Les renvois ne tiennent que tant que le boîtier reste connecté : Traccar relit le boîtier
	# dans son cache à chaque essai, et l'en retire à la déconnexion. Le boîtier simulé garde
	# donc sa connexion ouverte, comme un Teltonika réglé pour.
	echo "6. API arrêtée $outage_minutes minutes, boîtier connecté"
	before=$(received)
	sent=$(((outage_minutes + 2) / 3))
	docker stop "$api" >/dev/null
	node "$work/teltonika-hold.mjs" 127.0.0.1 "$port" "$imei" "$sent" 180 &
	holder=$!
	sleep $((outage_minutes * 60))
	docker start "$api" >/dev/null
	allowed="$allowed$(ip_of "$api")|"
	echo "   $sent positions envoyées pendant la coupure, attente des renvois"
	lost=0
	wait_received $((before + sent)) 1200 || lost=1
	kill "$holder" 2>/dev/null || true
	wait "$holder" 2>/dev/null || true
	[ "$lost" = 0 ] || fail "positions perdues : $(($(received) - before)) reçues sur $sent"
fi

echo "7. Aucune connexion vers l'extérieur"
sleep 2
docker stop "$capture" >/dev/null
docker cp "$capture:/tmp/cap.pcap" "$work/cap.pcap"
destinations=$(docker run --rm -v "$work":/w "$capture_image" tcpdump -n -r /w/cap.pcap 2>/dev/null |
	sed -n -E 's/.* > ([0-9.]+)\.[0-9]+: .*/\1/p' | sort -u)
# Les messages des étapes 3 et 4 font au moins une connexion vers l'API : une capture vide
# veut dire que la capture n'a pas marché, pas que Traccar n'a rien ouvert.
grep -q -x "$api_ip" <<<"$destinations" || fail "la capture ne voit pas la connexion vers l'API"
outside=$(printf '%s\n' "$destinations" | grep -v -E "^(${allowed//./\\.}127\..*)$" || true)
[ -z "$outside" ] || fail "Traccar a ouvert des connexions vers : $outside"

echo "Traccar : tout est bon."
