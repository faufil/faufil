#!/usr/bin/env bash
# Tests deploy/faufil and deploy/backup/backup.sh without Docker: `docker` is a
# fake that records its calls. Run: bash deploy/faufil.test.sh
set -euo pipefail

src="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

# Fake docker: logs every call; FAKE_FAIL=<word> fails the call containing it.
fake="$work/docker"
cat >"$fake" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_LOG"
# What the proxy fingerprint was when the services were (re)started.
if [[ "$*" == *" up "* ]]; then echo "proxy-config=${FAUFIL_PROXY_CONFIG:-}" >>"$FAKE_LOG"; fi
if [ -n "${FAKE_FAIL:-}" ] && [[ "$*" == *"$FAKE_FAIL"* ]]; then exit 1; fi
# `compose run` reads its stdin like the real one when asked (FAKE_STDIN=1).
if [ "${FAKE_STDIN:-}" = 1 ] && [[ "$*" == *" run "* ]]; then cat >/dev/null; fi
# Like the real list, more lines follow the first one: a reader that stops early (grep -q)
# makes this write fail.
if [[ "$*" == *"backup list"* ]]; then
	echo "faufil-20261220T030000Z.dump  1M"
	for i in $(seq 1 5000); do echo "faufil-2026110${i}T030000Z.dump  1M"; done
fi
exit 0
EOF
chmod +x "$fake"
export FAKE_LOG="$work/calls.log" FAUFIL_DOCKER="$fake" FAUFIL_YES=1

# A throwaway repository with a copy of deploy/ and a tagged version.
make_repo() {
	local r="$1"
	mkdir -p "$r"
	cp -R "$src" "$r/deploy"
	rm -f "$r/deploy/.env"
	git -C "$r" init -q -b main
	git -C "$r" add -A
	git -C "$r" -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q -m init
	git -C "$r" -c tag.gpgsign=false tag v1
}
fill_env() {
	sed -i.bak \
		-e 's|^FAUFIL_DOMAIN=.*|FAUFIL_DOMAIN=faufil.example.org|' \
		-e 's|^ACME_EMAIL=.*|ACME_EMAIL=admin@example.org|' \
		-e 's|^SMTP_HOST=.*|SMTP_HOST=smtp.example.org|' \
		-e 's|^SMTP_FROM=.*|SMTP_FROM=Faufil <faufil@example.org>|' "$1/deploy/.env"
	rm -f "$1/deploy/.env.bak"
}
calls() { cat "$FAKE_LOG" 2>/dev/null || true; }

# Case 1: init creates .env with secrets, never twice.
repo="$work/r1"; make_repo "$repo"
"$repo/deploy/faufil" init >/dev/null 2>&1 || bash "$repo/deploy/faufil" init >/dev/null
env_file="$repo/deploy/.env"
[ -f "$env_file" ] || fail "init n'a pas créé deploy/.env"
if grep -q __GENERATE__ "$env_file"; then fail "un secret n'a pas été généré"; fi
for v in BETTER_AUTH_SECRET POSTGRES_PASSWORD MQTT_PASSWORD; do
	grep -Eq "^$v=[0-9a-f]{64}$" "$env_file" || fail "$v mal généré"
done
a="$(grep ^BETTER_AUTH_SECRET= "$env_file")"
[ "$(grep -E '^(BETTER_AUTH_SECRET|POSTGRES_PASSWORD|MQTT_PASSWORD)=' "$env_file" | sort -u | wc -l | tr -d ' ')" = 3 ] \
	|| fail "les trois secrets doivent être distincts"
echo "FAUFIL_DOMAIN=gardé" >>"$env_file"
bash "$repo/deploy/faufil" init >/dev/null
grep -q "FAUFIL_DOMAIN=gardé" "$env_file" || fail "init a écrasé un .env existant"
[ "$a" = "$(grep ^BETTER_AUTH_SECRET= "$env_file")" ] || fail "init a régénéré un secret"
[ "$(wc -c <"$repo/deploy/.env.example")" -gt 0 ] || fail ".env.example vide"
if [ "$(ls -A "$repo/deploy" | grep -c '^\.env\.')" -gt 1 ]; then fail "fichier temporaire laissé par init"; fi

# Case 1b: init fills empty or missing secrets without touching the values already set.
repo="$work/r1b"; make_repo "$repo"
bash "$repo/deploy/faufil" init >/dev/null
env_file="$repo/deploy/.env"
kept="$(grep ^BETTER_AUTH_SECRET= "$env_file")"
sed -i.bak -e 's|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=|' -e '/^MQTT_PASSWORD=/d' "$env_file"
rm -f "$env_file.bak"
bash "$repo/deploy/faufil" init >/dev/null
for v in POSTGRES_PASSWORD MQTT_PASSWORD; do
	grep -Eq "^$v=[0-9a-f]{64}$" "$env_file" || fail "init n'a pas complété $v"
	[ "$(grep -c "^$v=" "$env_file")" = 1 ] || fail "$v en double après init"
done
[ "$kept" = "$(grep ^BETTER_AUTH_SECRET= "$env_file")" ] || fail "init a touché à un secret présent"
before="$(cat "$env_file")"
bash "$repo/deploy/faufil" init >/dev/null
[ "$before" = "$(cat "$env_file")" ] || fail "init a modifié un .env complet"

# Case 1c: the scripts run directly (./deploy/faufil).
for f in faufil backup/backup.sh verify-e2e.sh verify-restore-e2e.sh; do
	[ -x "$src/$f" ] || fail "deploy/$f n'est pas exécutable (git update-index --chmod=+x)"
done

# Case 1d: the database volume is mounted on PGDATA, else the data dies with the container.
pgdata="$(sed -n 's/^ *PGDATA: *\([^ ]*\) *$/\1/p' "$src/compose.yml")"
[ -n "$pgdata" ] || fail "compose.yml doit fixer PGDATA"
grep -Eq "^ *- postgres_data:$pgdata\$" "$src/compose.yml" || fail "postgres_data n'est pas monté sur PGDATA ($pgdata)"

# Case 1e: the API gets the map style too, it announces it to the Field app (/instance-config).
api_env="$(sed -n '/^x-api-environment:/,/^$/p' "$src/compose.yml")"
echo "$api_env" | grep -q "FAUFIL_MAP_STYLE_URL:" || fail "l'API doit recevoir FAUFIL_MAP_STYLE_URL"
# Case 1f: the command app reads the relief of its 3D map at start.
command_env="$(sed -n '/^  command:/,/^  backup:/p' "$src/compose.yml")"
echo "$command_env" | grep -q "FAUFIL_TERRAIN_URL:" || fail "l'App Coordination doit recevoir FAUFIL_TERRAIN_URL"

# Case 2: start refuses an incomplete configuration, names the variable, runs nothing.
repo="$work/r2"; make_repo "$repo"
bash "$repo/deploy/faufil" init >/dev/null
: >"$FAKE_LOG"
if out="$(bash "$repo/deploy/faufil" start 2>&1)"; then fail "start doit refuser un .env incomplet"; fi
echo "$out" | grep -q FAUFIL_DOMAIN || fail "le message doit nommer FAUFIL_DOMAIN"
echo "$out" | grep -q ACME_EMAIL || fail "le message doit nommer ACME_EMAIL"
[ -z "$(calls)" ] || fail "start a appelé docker avec un .env incomplet"

# Case 2b: a variable under its former name stops every command, with its new name.
r2b="$work/r2b"; make_repo "$r2b"
bash "$r2b/deploy/faufil" init >/dev/null; fill_env "$r2b"
echo "export NAVIS_TERRAIN_URL=off" >>"$r2b/deploy/.env"
for cmd in start update status backup; do
	: >"$FAKE_LOG"
	if out="$(bash "$r2b/deploy/faufil" "$cmd" 2>&1)"; then fail "$cmd doit refuser une variable NAVIS_*"; fi
	echo "$out" | grep -q "NAVIS_TERRAIN_URL" || fail "le message doit nommer l'ancienne variable"
	echo "$out" | grep -q "FAUFIL_TERRAIN_URL" || fail "le message doit donner le nouveau nom"
	[ -z "$(calls)" ] || fail "$cmd a appelé docker avec une variable NAVIS_*"
done

# Case 3: a complete start builds then starts; ntfy is only published on request.
fill_env "$repo"
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" start >/dev/null
calls | grep -q "up -d --build" || fail "start doit faire up -d --build"
calls | grep -q "compose.yml" || fail "start doit utiliser deploy/compose.yml"
if calls | grep -q "compose.ntfy-lan.yml"; then fail "ntfy publié sans demande"; fi
echo "FAUFIL_NTFY_LAN_PORT=8083" >>"$repo/deploy/.env"
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" start >/dev/null
calls | grep -q "compose.ntfy-lan.yml" || fail "ntfy doit être publié quand FAUFIL_NTFY_LAN_PORT est renseigné"

# Case 4: a value with spaces and angle brackets (SMTP_FROM) breaks nothing.
bash "$repo/deploy/faufil" status >/dev/null || fail "status doit marcher avec SMTP_FROM contenant des chevrons"

# Case 5: update chains backup, build, migration, restart, in that order.
repo="$work/r5"; make_repo "$repo"
bash "$repo/deploy/faufil" init >/dev/null; fill_env "$repo"
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" update v1 >/dev/null
order="$(calls | grep -nE 'backup run| build|migrate|up -d --remove-orphans' | cut -d: -f1 | tr '\n' ' ')"
[ "$(calls | grep -cE 'backup run')" = 1 ] || fail "update doit sauvegarder une fois"
backup_line="$(calls | grep -n 'backup run' | head -1 | cut -d: -f1)"
build_line="$(calls | grep -nE 'compose .* build( |$)' | head -1 | cut -d: -f1)"
migrate_line="$(calls | grep -n 'migrate' | head -1 | cut -d: -f1)"
up_line="$(calls | grep -n 'up -d --remove-orphans' | tail -1 | cut -d: -f1)"
{ [ "$backup_line" -lt "$build_line" ] && [ "$build_line" -lt "$migrate_line" ] && [ "$migrate_line" -lt "$up_line" ]; } \
	|| fail "ordre attendu sauvegarde < build < migrate < up (obtenu : $order)"

# Case 5b: update takes its backup with --update, and retention only runs once the
# migrations pass. A failed retention does not fail a finished update.
calls | grep -q "backup run --update" || fail "update doit faire backup run --update"
prune_line="$(calls | grep -n 'backup prune' | tail -1 | cut -d: -f1)"
{ [ -n "$prune_line" ] && [ "$prune_line" -gt "$migrate_line" ]; } || fail "update doit trier les sauvegardes après les migrations"
: >"$FAKE_LOG"
if FAKE_FAIL="compose.yml build" bash "$repo/deploy/faufil" update v1 >/dev/null 2>&1; then fail "update doit échouer si la construction échoue"; fi
if calls | grep -q "backup prune"; then fail "un update arrêté avant les migrations ne doit rien effacer"; fi
: >"$FAKE_LOG"
out="$(FAKE_FAIL="backup prune" bash "$repo/deploy/faufil" update v1 2>&1)" || fail "un tri raté ne doit pas faire échouer update"
echo "$out" | grep -q "Mise à jour terminée" || fail "update doit aller au bout malgré un tri raté"

# Case 6: a failed migration stops update without restarting the services.
: >"$FAKE_LOG"
if out="$(FAKE_FAIL=migrate bash "$repo/deploy/faufil" update v1 2>&1)"; then fail "update doit échouer si la migration échoue"; fi
echo "$out" | grep -qi "migrations ont échoué" || fail "message de migration attendu"
if calls | grep -q "up -d --remove-orphans"; then fail "les services ont été relancés sur une migration ratée"; fi

# Case 7: a failed backup cancels update before touching the code.
: >"$FAKE_LOG"
if FAKE_FAIL="backup run" bash "$repo/deploy/faufil" update v1 >/dev/null 2>&1; then fail "update doit échouer sans sauvegarde"; fi
if calls | grep -qE ' build|migrate'; then fail "update a continué sans sauvegarde"; fi

# Case 7b: only the offsite copy fails (code 3): update carries on; other codes cancel it.
cat >"$work/docker3" <<'EOF2'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_LOG"
if [[ "$*" == *"backup run"* ]]; then exit 3; fi
exit 0
EOF2
chmod +x "$work/docker3"
: >"$FAKE_LOG"
out="$(FAUFIL_DOCKER="$work/docker3" bash "$repo/deploy/faufil" update v1 2>&1)" || fail "update doit continuer quand seule la copie externe échoue"
echo "$out" | grep -qi "copie externe" || fail "avertissement sur la copie externe attendu"
calls | grep -q "migrate" || fail "update a dû migrer malgré l'échec de la copie externe"

# Case 8: an unknown version changes nothing.
: >"$FAKE_LOG"
if FAKE_FAIL=zzz bash "$repo/deploy/faufil" update v9 >/dev/null 2>&1; then fail "version inconnue acceptée"; fi
if calls | grep -qE ' build|migrate'; then fail "update a continué avec une version inconnue"; fi

# Case 9: restore refuses an unknown backup, and stops without confirmation.
: >"$FAKE_LOG"
if bash "$repo/deploy/faufil" restore faufil-inconnu.dump >/dev/null 2>&1; then fail "restore d'une sauvegarde inconnue"; fi
if calls | grep -q "stop api"; then fail "restore a arrêté l'API pour une sauvegarde inconnue"; fi
: >"$FAKE_LOG"
if (FAUFIL_YES=0 bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump </dev/null >/dev/null 2>&1); then fail "restore sans confirmation"; fi
if calls | grep -q "stop api"; then fail "restore a arrêté l'API sans confirmation"; fi
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump >/dev/null
calls | grep -q "stop api scheduler" || fail "restore doit arrêter l'API et le planificateur"
calls | grep -q "backup restore faufil-20261220T030000Z.dump" || fail "restore doit appeler backup restore"
# The answer typed at the confirmation is not swallowed by the `compose run` before it.
: >"$FAKE_LOG"
printf 'o\n' | FAKE_STDIN=1 FAUFIL_YES=0 bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump >/dev/null \
	|| fail "restore confirmé au clavier refusé"
calls | grep -q "stop api scheduler" || fail "restore confirmé au clavier doit arrêter l'API"

# Case 9a: a restore that changed nothing (code 1) puts the services back up on the
# old database; any other code leaves the API stopped.
: >"$FAKE_LOG"
if out="$(FAKE_FAIL="backup restore" bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump 2>&1)"; then fail "restore raté accepté"; fi
echo "$out" | grep -q "la base en service n'a pas changé" || fail "message attendu sur la base inchangée : $out"
stop_line="$(calls | grep -n 'stop api' | head -1 | cut -d: -f1)"
up_line="$(calls | grep -n 'up -d --remove-orphans' | tail -1 | cut -d: -f1 || true)"
{ [ -n "$up_line" ] && [ "$up_line" -gt "$stop_line" ]; } || fail "un restore raté doit relancer les services : $(calls)"
cat >"$work/docker4" <<'EOF2'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_LOG"
if [[ "$*" == *"backup list"* ]]; then echo "faufil-20261220T030000Z.dump  1M"; fi
if [[ "$*" == *"backup restore"* ]]; then exit 4; fi
exit 0
EOF2
chmod +x "$work/docker4"
: >"$FAKE_LOG"
if FAUFIL_DOCKER="$work/docker4" bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump >/dev/null 2>&1; then fail "restore partiel accepté"; fi
if calls | grep -qE "up -d (--build|--remove-orphans)"; then fail "un restore partiel ne doit pas relancer les services : $(calls)"; fi
# restore --undo puts back the database the last restore replaced, API stopped meanwhile.
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" restore --undo >/dev/null || fail "restore --undo refusé : $(calls)"
stop_line="$(calls | grep -n 'stop api scheduler' | head -1 | cut -d: -f1 || true)"
undo_line="$(calls | grep -n 'backup undo-restore' | head -1 | cut -d: -f1 || true)"
up_line="$(calls | grep -n 'up -d --build' | tail -1 | cut -d: -f1 || true)"
{ [ -n "$stop_line" ] && [ -n "$undo_line" ] && [ -n "$up_line" ] && [ "$stop_line" -lt "$undo_line" ] && [ "$undo_line" -lt "$up_line" ]; } \
	|| fail "restore --undo : arrêt, échange, redémarrage attendus : $(calls)"
: >"$FAKE_LOG"
if (FAUFIL_YES=0 bash "$repo/deploy/faufil" restore --undo </dev/null >/dev/null 2>&1); then fail "restore --undo sans confirmation"; fi
if calls | grep -q "undo-restore"; then fail "restore --undo sans confirmation a touché à la base"; fi

# Case 9b: start and update have Caddy check the Caddyfile before any restart, and a
# refused one stops them with the running proxy untouched.
repo="$work/r9b"; make_repo "$repo"
bash "$repo/deploy/faufil" init >/dev/null; fill_env "$repo"
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" start >/dev/null
validate_line="$(calls | grep -n 'caddy caddy validate' | head -1 | cut -d: -f1 || true)"
up_line="$(calls | grep -n 'up -d --build' | head -1 | cut -d: -f1)"
{ [ -n "$validate_line" ] && [ "$validate_line" -lt "$up_line" ]; } || fail "start doit valider le Caddyfile avant up"
: >"$FAKE_LOG"
if out="$(FAKE_FAIL="caddy validate" bash "$repo/deploy/faufil" start 2>&1)"; then fail "start doit échouer sur un Caddyfile refusé"; fi
echo "$out" | grep -q "Caddy refuse deploy/Caddyfile" || fail "message clair attendu sur un Caddyfile refusé : $out"
if calls | grep -qE ' up |stop'; then fail "start a touché aux services avec un Caddyfile refusé"; fi
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" update v1 >/dev/null
build_line="$(calls | grep -nE 'compose .* build( |$)' | head -1 | cut -d: -f1)"
validate_line="$(calls | grep -n 'caddy caddy validate' | head -1 | cut -d: -f1 || true)"
migrate_line="$(calls | grep -n 'migrate' | head -1 | cut -d: -f1)"
{ [ -n "$validate_line" ] && [ "$build_line" -lt "$validate_line" ] && [ "$validate_line" -lt "$migrate_line" ]; } \
	|| fail "update doit valider le Caddyfile après le build et avant les migrations"
: >"$FAKE_LOG"
if FAKE_FAIL="caddy validate" bash "$repo/deploy/faufil" update v1 >/dev/null 2>&1; then fail "update doit échouer sur un Caddyfile refusé"; fi
if calls | grep -qE 'migrate|up -d --remove-orphans'; then fail "update a continué avec un Caddyfile refusé"; fi

# Case 9c: a changed Caddyfile or certificate changes the fingerprint given to compose, so
# `up` recreates the proxy, which reads the new file. Unchanged: same fingerprint.
fingerprint() { : >"$FAKE_LOG"; bash "$repo/deploy/faufil" start >/dev/null; calls | grep '^proxy-config=' | tail -1 || true; }
f1="$(fingerprint)"
[ "$f1" != "proxy-config=" ] || fail "start doit donner une empreinte du proxy à compose"
[ "$(fingerprint)" = "$f1" ] || fail "l'empreinte doit rester la même sans changement"
echo "# local" >>"$repo/deploy/Caddyfile"
f2="$(fingerprint)"
[ "$f2" != "$f1" ] || fail "un Caddyfile modifié doit changer l'empreinte"

# Case 9d: internal certificate from deploy/certs, named in deploy/.env.
[ -d "$repo/deploy/certs" ] || fail "start doit créer deploy/certs"
grep -q "./certs:/etc/caddy/certs:ro" "$src/compose.yml" || fail "deploy/certs doit être monté en lecture seule dans caddy"
grep -q 'FAUFIL_TLS_FILES: "${FAUFIL_TLS_CERT:+-files}"' "$src/compose.yml" || fail "FAUFIL_TLS_CERT doit choisir le certificat de deploy/certs"
grep -q 'import tls{$FAUFIL_TLS_FILES}' "$src/Caddyfile" || fail "le Caddyfile doit importer le snippet tls{\$FAUFIL_TLS_FILES}"
git -C "$src/.." check-ignore -q deploy/certs/cert.pem || fail "deploy/certs doit être ignoré par git"
echo "FAUFIL_TLS_CERT=cert.pem" >>"$repo/deploy/.env"
: >"$FAKE_LOG"
if out="$(bash "$repo/deploy/faufil" start 2>&1)"; then fail "FAUFIL_TLS_CERT sans FAUFIL_TLS_KEY accepté"; fi
echo "$out" | grep -q FAUFIL_TLS_KEY || fail "le message doit nommer FAUFIL_TLS_KEY : $out"
echo "FAUFIL_TLS_KEY=key.pem" >>"$repo/deploy/.env"
if out="$(bash "$repo/deploy/faufil" start 2>&1)"; then fail "certificat absent accepté"; fi
echo "$out" | grep -q "deploy/certs/cert.pem introuvable" || fail "le message doit nommer le fichier absent : $out"
[ -z "$(calls)" ] || fail "start a appelé docker sans le certificat"
echo cert >"$repo/deploy/certs/cert.pem"; echo key >"$repo/deploy/certs/key.pem"
f3="$(fingerprint)"
[ "$f3" != "$f2" ] || fail "un certificat ajouté doit changer l'empreinte"
echo renewed >"$repo/deploy/certs/cert.pem"
[ "$(fingerprint)" != "$f3" ] || fail "un certificat renouvelé doit changer l'empreinte"
sed -i.bak -e 's|^FAUFIL_TLS_KEY=.*|FAUFIL_TLS_KEY=/root/key.pem|' "$repo/deploy/.env"; rm -f "$repo/deploy/.env.bak"
if out="$(bash "$repo/deploy/faufil" start 2>&1)"; then fail "chemin accepté dans FAUFIL_TLS_KEY"; fi
echo "$out" | grep -q "sans chemin" || fail "le message doit refuser un chemin : $out"

# Case 10: local retention keeps 7 days and 4 weeks, nothing else.
bdir="$work/backups"; mkdir -p "$bdir"
# 30 days of backups, two a day (the most recent must win).
for i in $(seq 0 29); do
	day="$(date -u -d "2026-12-20 -$i day" +%Y%m%d 2>/dev/null || date -u -j -v-"${i}"d -f %Y-%m-%d 2026-12-20 +%Y%m%d)"
	: >"$bdir/faufil-${day}T030000Z.dump"; echo x >"$bdir/faufil-${day}T030000Z.dump"
	echo x >"$bdir/faufil-${day}T120000Z.dump"
done
BACKUP_DIR="$bdir" bash "$src/backup/backup.sh" prune >/dev/null
left="$(ls "$bdir" | wc -l | tr -d ' ')"
for day in 20261220 20261219 20261218 20261217 20261216 20261215 20261214; do
	[ -e "$bdir/faufil-${day}T120000Z.dump" ] || fail "la sauvegarde la plus récente du $day doit rester"
	[ ! -e "$bdir/faufil-${day}T030000Z.dump" ] || fail "la plus ancienne du $day doit partir"
done
[ -e "$bdir/faufil-20261212T120000Z.dump" ] && fail "le 12/12 est hors des 7 jours et n'est pas le dernier de sa semaine" || true
# Weeks (Monday to Sunday): 14-20/12 (already covered), 7-13/12, 30/11-6/12, 23-29/11, so
# Sundays 13/12, 6/12 and 29/11 remain on top of the 7 days.
for day in 20261213 20261206 20261129; do
	[ -e "$bdir/faufil-${day}T120000Z.dump" ] || fail "le dernier de la semaine du $day doit rester"
done
[ "$left" = 10 ] || fail "10 sauvegardes attendues (7 jours + 3 semaines), obtenu $left"

# Case 11: empty list without error; restore refuses an unknown name, database untouched.
empty="$work/empty"; mkdir -p "$empty"
[ -z "$(BACKUP_DIR="$empty" bash "$src/backup/backup.sh" list)" ] || fail "liste vide attendue"
if BACKUP_DIR="$empty" bash "$src/backup/backup.sh" restore faufil-x.dump >/dev/null 2>&1; then fail "restore d'un fichier absent accepté"; fi

# Case 12: the offsite copy groups by host and tags. Every dump has its own dated
# name, so restic's default grouping (host and paths) made each copy its own group and
# kept them all.
fakebin="$work/fakebin"; mkdir -p "$fakebin"
cat >"$fakebin/restic" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$RESTIC_LOG"
EOF
chmod +x "$fakebin/restic"
export RESTIC_LOG="$work/restic.log"; : >"$RESTIC_LOG"
(
	PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b"
	# shellcheck source=backup/backup.sh
	source "$src/backup/backup.sh"
	log() { :; }
	copy_offsite "$bdir/faufil-20261220T120000Z.dump" && forget_offsite
) || fail "copy_offsite et forget_offsite doivent réussir avec un restic qui répond"
grep -q -- "^forget --tag faufil-pg --group-by host,tags " "$RESTIC_LOG" \
	|| fail "restic forget doit grouper par hôte et étiquettes : $(cat "$RESTIC_LOG")"

# Case 13: the backup taken by update survives every other backup of the same day, and
# KEEP_UPDATE_DAYS days in all. Real backup.sh, fake pg_dump.
printf '#!/usr/bin/env bash\necho dump\n' >"$fakebin/pg_dump"
chmod +x "$fakebin/pg_dump"
ub="$work/update-backups"; mkdir -p "$ub"
b() { PATH="$fakebin:$PATH" BACKUP_DIR="$ub" bash "$src/backup/backup.sh" "$@" >/dev/null; }
count() { ls "$ub" | grep -c -- "$1" || true; }
# The day N days ago, GNU or BSD date.
ago() { date -u -d "-$1 day" +%Y%m%d 2>/dev/null || date -u -v-"$1"d +%Y%m%d; }
today="$(ago 0)"
echo x >"$ub/faufil-${today}T000001Z.dump"
# An update that stops before its migrations deletes nothing.
b run --update
[ -e "$ub/faufil-${today}T000001Z.dump" ] || fail "run --update a effacé une sauvegarde antérieure"
# Two updates the same day, then a backup by hand: both update backups stay.
b run --update
[ "$(count '-update.dump')" = 2 ] || fail "deux sauvegardes d'update attendues, obtenu : $(ls "$ub")"
b prune
b run
[ "$(count '-update.dump')" = 2 ] || fail "une sauvegarde à la main a effacé celle d'un update : $(ls "$ub")"
[ ! -e "$ub/faufil-${today}T000001Z.dump" ] || fail "la sauvegarde ordinaire plus ancienne du jour doit partir"
# Kept KEEP_UPDATE_DAYS full days, not more (outside the daily and weekly ones).
old7="$(ago 7)"; old9="$(ago 9)"
echo x >"$ub/faufil-${old7}T000001Z-update.dump"; echo x >"$ub/faufil-${old7}T120000Z.dump"
echo x >"$ub/faufil-${old9}T000001Z-update.dump"; echo x >"$ub/faufil-${old9}T120000Z.dump"
KEEP_DAILY=1 KEEP_WEEKLY=0 b prune
[ -e "$ub/faufil-${old7}T000001Z-update.dump" ] || fail "la sauvegarde d'update d'il y a 7 jours doit rester"
[ ! -e "$ub/faufil-${old9}T000001Z-update.dump" ] || fail "la sauvegarde d'update d'il y a 9 jours doit partir"
# backup --list tells it apart.
listed="$(PATH="$fakebin:$PATH" BACKUP_DIR="$ub" bash "$src/backup/backup.sh" list)"
grep -q -- "-update.dump .*avant mise à jour" <<<"$listed" || fail "la liste doit signaler la sauvegarde d'update : $listed"
# Offsite: its own tag, kept KEEP_UPDATE_DAYS days, and nothing forgotten before the migrations.
: >"$RESTIC_LOG"
PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b" BACKUP_DIR="$ub" \
	bash "$src/backup/backup.sh" run --update >/dev/null || fail "run --update avec restic"
grep -q -- "--tag faufil-pg-update " "$RESTIC_LOG" || fail "copie d'update sans son étiquette : $(cat "$RESTIC_LOG")"
if grep -q "^forget" "$RESTIC_LOG"; then fail "run --update ne doit rien effacer de la copie externe"; fi
PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b" BACKUP_DIR="$ub" \
	bash "$src/backup/backup.sh" prune >/dev/null || fail "prune avec restic"
grep -q -- "^forget --tag faufil-pg-update --group-by host,tags --keep-within 7d " "$RESTIC_LOG" \
	|| fail "la copie externe doit garder 7 jours les sauvegardes d'update : $(cat "$RESTIC_LOG")"
# A failed restic command is reported (it used to be lost inside the `if`).
printf '#!/usr/bin/env bash\necho "$*" >>"$RESTIC_LOG"\n[ "$1" = backup ] && exit 1\nexit 0\n' >"$fakebin/restic"
rc=0
PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b" BACKUP_DIR="$ub" \
	bash "$src/backup/backup.sh" run >/dev/null 2>&1 || rc=$?
[ "$rc" = 3 ] || fail "un restic backup raté doit donner le code 3, obtenu $rc"

# Case 14: the offsite copy carries the uploaded files with the dump, in one snapshot, so
# they share its retention. The local backup stays database only.
up="$work/uploads"; mkdir -p "$up"; echo photo >"$up/a.webp"
ob="$work/offsite-backups"; mkdir -p "$ob"
printf '#!/usr/bin/env bash\necho "$*" >>"$RESTIC_LOG"\n' >"$fakebin/restic"
bk_offsite() { PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b" BACKUP_DIR="$ob" UPLOADS_DIR="$up" bash "$src/backup/backup.sh" "$@"; }
: >"$RESTIC_LOG"
bk_offsite run >/dev/null || fail "run avec restic et fichiers"
grep -qE "^backup $ob/faufil-[0-9TZ]+\.dump $up --tag faufil-pg " "$RESTIC_LOG" \
	|| fail "la copie externe doit contenir la sauvegarde et les fichiers : $(cat "$RESTIC_LOG")"
: >"$RESTIC_LOG"
bk_offsite run --update >/dev/null || fail "run --update avec restic et fichiers"
grep -qE "^backup $ob/faufil-[0-9TZ]+-update\.dump $up --tag faufil-pg-update " "$RESTIC_LOG" \
	|| fail "la copie d'update doit contenir les fichiers aussi : $(cat "$RESTIC_LOG")"
[ -z "$(find "$ob" -name '*.uploads')" ] || fail "la sauvegarde locale ne doit pas copier les fichiers"

# Case 15: fetch lists the offsite copies, and brings one back: the dump next to the local
# ones, the files in a folder named after it. Fake restic restore: writes what a snapshot
# holds under --target, at the original paths.
cat >"$fakebin/restic" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$RESTIC_LOG"
if [ "$1" = restore ]; then
	while [ "$#" -gt 0 ]; do [ "$1" = --target ] && t="$2"; shift; done
	mkdir -p "$t$BACKUP_DIR" "$t$UPLOADS_DIR/layers"
	echo dump >"$t$BACKUP_DIR/faufil-20261101T030000Z.dump"
	echo old-photo >"$t$UPLOADS_DIR/b.webp"
	echo tile >"$t$UPLOADS_DIR/layers/t.png"
fi
exit 0
EOF
chmod +x "$fakebin/restic"
fb="$work/fetch-backups"; mkdir -p "$fb"
fup="$work/fetch-uploads"; mkdir -p "$fup"; echo current >"$fup/current.webp"
bk_fetch() { PATH="$fakebin:$PATH" RESTIC_REPOSITORY="s3:https://example.invalid/b" BACKUP_DIR="$fb" UPLOADS_DIR="$fup" bash "$src/backup/backup.sh" "$@"; }
: >"$RESTIC_LOG"
bk_fetch offsite >/dev/null || fail "offsite doit lister les copies externes"
grep -q "^snapshots --host faufil-self-hosted" "$RESTIC_LOG" || fail "offsite doit appeler restic snapshots : $(cat "$RESTIC_LOG")"
out="$(bk_fetch fetch latest)" || fail "fetch latest doit réussir : $out"
grep -q "^restore latest --host faufil-self-hosted --target " "$RESTIC_LOG" || fail "fetch doit appeler restic restore : $(cat "$RESTIC_LOG")"
[ -s "$fb/faufil-20261101T030000Z.dump" ] || fail "fetch doit poser la sauvegarde avec les autres : $(ls -A "$fb")"
[ -s "$fb/faufil-20261101T030000Z.uploads/layers/t.png" ] || fail "fetch doit poser les fichiers à côté : $(find "$fb")"
[ "$(ls -A "$fb" | wc -l | tr -d ' ')" = 2 ] || fail "fetch ne doit laisser que la sauvegarde et ses fichiers : $(ls -A "$fb")"
[ -s "$fup/current.webp" ] || fail "fetch ne doit pas toucher aux fichiers en service"
echo "$out" | grep -q "restore faufil-20261101T030000Z.dump" || fail "fetch doit dire comment restaurer : $out"
bk_fetch list | grep -q "^faufil-20261101T030000Z.dump  .*avec fichiers" || fail "la liste doit signaler les fichiers : $(bk_fetch list)"
if out="$(PATH="$fakebin:$PATH" BACKUP_DIR="$fb" bash "$src/backup/backup.sh" fetch latest 2>&1)"; then fail "fetch sans RESTIC_REPOSITORY accepté"; fi
echo "$out" | grep -q RESTIC_REPOSITORY || fail "fetch sans dépôt doit nommer RESTIC_REPOSITORY : $out"

# Case 16: restore --files puts the fetched files in place of the current ones, after the
# database; without --files, the files are left alone. Fake psql and pg_restore.
printf '#!/usr/bin/env bash\nexit 0\n' >"$fakebin/psql"; cp "$fakebin/psql" "$fakebin/pg_restore"
chmod +x "$fakebin/psql" "$fakebin/pg_restore"
bk_fetch restore faufil-20261101T030000Z.dump >/dev/null || fail "restore sans --files"
[ -s "$fup/current.webp" ] || fail "restore sans --files a touché aux fichiers"
bk_fetch restore faufil-20261101T030000Z.dump --files >/dev/null || fail "restore --files"
[ -s "$fup/b.webp" ] && [ -s "$fup/layers/t.png" ] || fail "restore --files doit remettre les fichiers : $(find "$fup")"
[ ! -e "$fup/current.webp" ] || fail "restore --files doit remplacer les fichiers, pas les mélanger"
[ "$(ls -A "$fup" | wc -l | tr -d ' ')" = 2 ] || fail "dossier temporaire laissé dans les fichiers : $(ls -A "$fup")"
[ -s "$fb/faufil-20261101T030000Z.uploads/b.webp" ] || fail "restore --files doit garder la copie rapatriée"
if bk_fetch restore faufil-20261220T030000Z.dump --files >/dev/null 2>&1; then fail "restore --files d'une sauvegarde inconnue accepté"; fi
echo x >"$fb/faufil-20261102T030000Z.dump"
if bk_fetch restore faufil-20261102T030000Z.dump --files >/dev/null 2>&1; then fail "restore --files sans fichiers rapatriés accepté"; fi
# Retention removes the files with their dump.
KEEP_DAILY=1 KEEP_WEEKLY=0 TODAY=20261220 PATH="$fakebin:$PATH" BACKUP_DIR="$fb" bash "$src/backup/backup.sh" prune >/dev/null
[ ! -e "$fb/faufil-20261101T030000Z.uploads" ] || fail "la rétention doit effacer les fichiers avec leur sauvegarde"

# Case 16b: restore loads the backup into a new database and swaps the names only once
# pg_restore succeeded; a failed load drops the new database and leaves the old one.
# Fake psql: logs its SQL, says the database exists, FAKE_PSQL_FAIL=<text> fails a call
# with code 3, as psql does for an SQL error under ON_ERROR_STOP.
cat >"$fakebin/psql" <<'EOF'
#!/usr/bin/env bash
echo "psql $*" >>"$PG_LOG"
if [ -n "${FAKE_PSQL_FAIL:-}" ] && [[ "$*" == *"$FAKE_PSQL_FAIL"* ]]; then exit 3; fi
if [[ "$*" == *"FROM pg_database"* ]]; then echo 1; fi
exit 0
EOF
cat >"$fakebin/pg_restore" <<'EOF'
#!/usr/bin/env bash
echo "pg_restore $*" >>"$PG_LOG"
[ -z "${FAKE_PG_RESTORE_FAIL:-}" ]
EOF
chmod +x "$fakebin/psql" "$fakebin/pg_restore"
export PG_LOG="$work/pg.log"
rb="$work/restore-backups"; mkdir -p "$rb"; echo dump >"$rb/faufil-20261210T030000Z.dump"
bk_restore() { PATH="$fakebin:$PATH" BACKUP_DIR="$rb" RENAME_TRIES=1 bash "$src/backup/backup.sh" restore faufil-20261210T030000Z.dump "$@"; }
line_of() { grep -n -- "$1" "$PG_LOG" | head -1 | cut -d: -f1; }
: >"$PG_LOG"
bk_restore >/dev/null 2>&1 || fail "restore réussi refusé : $(cat "$PG_LOG")"
grep -q -- "--dbname faufil_restore " "$PG_LOG" || fail "pg_restore doit écrire dans faufil_restore : $(cat "$PG_LOG")"
if grep -q 'DROP DATABASE IF EXISTS "faufil" ' "$PG_LOG"; then fail "restore ne doit jamais supprimer la base en service"; fi
l_drop="$(line_of 'DROP DATABASE IF EXISTS "faufil_before_restore"')"
l_load="$(line_of '^pg_restore')"
l_old="$(line_of 'ALTER DATABASE "faufil" RENAME TO "faufil_before_restore"')"
l_new="$(line_of 'ALTER DATABASE "faufil_restore" RENAME TO "faufil"')"
{ [ -n "$l_drop" ] && [ -n "$l_old" ] && [ -n "$l_new" ] && [ "$l_drop" -lt "$l_load" ] && [ "$l_load" -lt "$l_old" ] && [ "$l_old" -lt "$l_new" ]; } \
	|| fail "ordre attendu : ancienne copie supprimée, chargement, échange des noms : $(cat "$PG_LOG")"
# A truncated or unreadable backup: error, the new database goes, no rename.
: >"$PG_LOG"
rc=0; FAKE_PG_RESTORE_FAIL=1 bk_restore >/dev/null 2>&1 || rc=$?
[ "$rc" = 1 ] || fail "une sauvegarde illisible doit donner le code 1, obtenu $rc"
if grep -q "RENAME" "$PG_LOG"; then fail "aucun renommage après un chargement raté : $(cat "$PG_LOG")"; fi
[ "$(grep -c 'DROP DATABASE IF EXISTS "faufil_restore"' "$PG_LOG")" = 2 ] || fail "la base neuve doit être supprimée après l'échec : $(cat "$PG_LOG")"
# A step before the first rename fails (full disk on CREATE DATABASE, a DROP refused):
# code 1, not psql's, so deploy/faufil restarts the services; no rename.
for step in 'CREATE DATABASE' 'DROP DATABASE IF EXISTS "faufil_before_restore"' 'DROP DATABASE IF EXISTS "faufil_restore"'; do
	: >"$PG_LOG"
	rc=0; FAKE_PSQL_FAIL="$step" bk_restore >/dev/null 2>&1 || rc=$?
	[ "$rc" = 1 ] || fail "un échec de « $step » doit donner le code 1, obtenu $rc"
	if grep -q "RENAME" "$PG_LOG"; then fail "aucun renommage après un échec de « $step » : $(cat "$PG_LOG")"; fi
done
# The new database cannot take the name: the old one gets it back, code 1.
: >"$PG_LOG"
rc=0; FAKE_PSQL_FAIL='"faufil_restore" RENAME' bk_restore >/dev/null 2>&1 || rc=$?
[ "$rc" = 1 ] || fail "un échange raté doit rendre son nom à l'ancienne base (code 1), obtenu $rc"
grep -q 'ALTER DATABASE "faufil_before_restore" RENAME TO "faufil"' "$PG_LOG" || fail "l'ancienne base doit reprendre son nom : $(cat "$PG_LOG")"
# undo-restore swaps the two names back through a third one, and needs the old database.
: >"$PG_LOG"
PATH="$fakebin:$PATH" RENAME_TRIES=1 bash "$src/backup/backup.sh" undo-restore >/dev/null 2>&1 || fail "undo-restore refusé : $(cat "$PG_LOG")"
renames="$(grep -o 'ALTER DATABASE "[a-z_]*" RENAME TO "[a-z_]*"' "$PG_LOG" | tr '\n' ';')"
[ "$renames" = 'ALTER DATABASE "faufil" RENAME TO "faufil_restore";ALTER DATABASE "faufil_before_restore" RENAME TO "faufil";ALTER DATABASE "faufil_restore" RENAME TO "faufil_before_restore";' ] \
	|| fail "undo-restore doit échanger les deux bases : $renames"
: >"$PG_LOG"
rc=0; FAKE_PSQL_FAIL='"faufil_before_restore" RENAME TO "faufil"' PATH="$fakebin:$PATH" RENAME_TRIES=1 bash "$src/backup/backup.sh" undo-restore >/dev/null 2>&1 || rc=$?
[ "$rc" = 1 ] || fail "un undo-restore raté doit remettre la base en service (code 1), obtenu $rc"
grep -q 'ALTER DATABASE "faufil_restore" RENAME TO "faufil";' "$PG_LOG" || fail "undo-restore raté : la base en service doit reprendre son nom : $(cat "$PG_LOG")"
: >"$PG_LOG"
rc=0; FAKE_PSQL_FAIL='DROP DATABASE IF EXISTS "faufil_restore"' PATH="$fakebin:$PATH" RENAME_TRIES=1 bash "$src/backup/backup.sh" undo-restore >/dev/null 2>&1 || rc=$?
[ "$rc" = 1 ] || fail "un undo-restore dont la suppression échoue doit donner le code 1, obtenu $rc"
if grep -q "RENAME" "$PG_LOG"; then fail "undo-restore : aucun renommage après une suppression ratée : $(cat "$PG_LOG")"; fi
# The files fail once the database is in place: code 4, the API must stay stopped.
mkdir -p "$rb/faufil-20261210T030000Z.uploads"; echo p >"$rb/faufil-20261210T030000Z.uploads/p.webp"
rc=0; : >"$work/a-file"; UPLOADS_DIR="$work/a-file/uploads" bk_restore --files >/dev/null 2>&1 || rc=$?
[ "$rc" = 4 ] || fail "des fichiers ratés après la base doivent donner le code 4, obtenu $rc"

# Case 17: deploy/faufil fetch and restore with files (fake docker).
repo="$work/r17"; make_repo "$repo"
bash "$repo/deploy/faufil" init >/dev/null; fill_env "$repo"
: >"$FAKE_LOG"
if out="$(bash "$repo/deploy/faufil" fetch 2>&1)"; then fail "fetch sans RESTIC_REPOSITORY accepté"; fi
echo "$out" | grep -q RESTIC_REPOSITORY || fail "fetch sans dépôt doit nommer RESTIC_REPOSITORY : $out"
[ -z "$(calls)" ] || fail "fetch sans dépôt a appelé docker"
echo "RESTIC_REPOSITORY=s3:https://example.invalid/b" >>"$repo/deploy/.env"
bash "$repo/deploy/faufil" fetch >/dev/null
calls | grep -q "backup offsite" || fail "fetch sans argument doit lister les copies externes"
: >"$FAKE_LOG"
bash "$repo/deploy/faufil" fetch latest >/dev/null
calls | grep -q "backup fetch latest" || fail "fetch latest doit rapatrier"
cat >"$work/docker-files" <<'EOF2'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_LOG"
if [[ "$*" == *"backup list"* ]]; then echo "faufil-20261101T030000Z.dump  1M  avec fichiers"; fi
exit 0
EOF2
chmod +x "$work/docker-files"
: >"$FAKE_LOG"
FAUFIL_DOCKER="$work/docker-files" bash "$repo/deploy/faufil" restore faufil-20261101T030000Z.dump >/dev/null
calls | grep -q "backup restore faufil-20261101T030000Z.dump --files" || fail "restore doit remettre les fichiers rapatriés : $(calls)"
# Refusing the second question restores the database only.
: >"$FAKE_LOG"
printf 'o\nn\n' | FAUFIL_DOCKER="$work/docker-files" FAUFIL_YES=0 bash "$repo/deploy/faufil" restore faufil-20261101T030000Z.dump >/dev/null
calls | grep -q "backup restore faufil-20261101T030000Z.dump$" || fail "restore sans les fichiers après un refus : $(calls)"
# A local backup (no files) is restored as before, with no second question.
: >"$FAKE_LOG"
printf 'o\n' | FAUFIL_YES=0 bash "$repo/deploy/faufil" restore faufil-20261220T030000Z.dump >/dev/null
calls | grep -q "backup restore faufil-20261220T030000Z.dump$" || fail "restore local inchangé : $(calls)"

echo "ok"
