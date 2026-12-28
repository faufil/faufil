#!/usr/bin/env bash
# Test for scripts/prepare-offgrid-box.sh, with osmium, tilemaker, pmtiles and curl
# replaced by stubs that log their calls (no network, no real tiles).
# Run: bash scripts/prepare-offgrid-box.test.sh
set -euo pipefail

src=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

bin="$work/bin"
mkdir -p "$bin"
log="$work/calls.log"
# Each stub logs its arguments and writes the file the real tool would write.
cat >"$bin/osmium" <<'SH'
#!/bin/sh
echo "osmium $*" >>"$CALLS"
while [ $# -gt 0 ]; do [ "$1" = -o ] && echo pbf >"$2"; shift; done
SH
cat >"$bin/tilemaker" <<'SH'
#!/bin/sh
echo "tilemaker $*" >>"$CALLS"
while [ $# -gt 0 ]; do [ "$1" = --output ] && echo mbtiles >"$2"; shift; done
SH
cat >"$bin/pmtiles" <<'SH'
#!/bin/sh
echo "pmtiles $*" >>"$CALLS"
for last; do :; done
echo pmtiles >"$last"
SH
# Mapterhorn's list: two of the four zoom-6 tiles around Grenoble, the others are "sea".
cat >"$bin/curl" <<'SH'
#!/bin/sh
echo "curl $*" >>"$CALLS"
while [ $# -gt 0 ]; do
  [ "$1" = -o ] && printf '{\n  "items": [\n    { "name": "planet.pmtiles" },\n    { "name": "6-32-22.pmtiles" },\n    { "name": "6-33-23.pmtiles" }\n  ]\n}\n' >"$2"
  shift
done
SH
chmod +x "$bin"/*
: >"$work/source.osm.pbf"
: >"$work/config.json.tm"
: >"$work/process.lua"

run() {
  # System dirs only: a real pmtiles elsewhere on PATH would hide case 5.
  CALLS="$log" PATH="$bin:/usr/bin:/bin" TILEMAKER_CONFIG="$work/config.json.tm" \
    TILEMAKER_PROCESS="$work/process.lua" \
    bash "$src/prepare-offgrid-box.sh" --source "$work/source.osm.pbf" \
    --west 5.55 --south 45.05 --east 5.75 --north 45.20 --out "$work/out" "$@"
}
calls() { cat "$log" 2>/dev/null || true; }

# Case 1: without --relief, the result is what it always was, and pmtiles is never needed.
out=$(run)
[ -f "$work/out/tiles.mbtiles" ] || fail "tiles.mbtiles manquant"
[ -f "$work/out/operation-area.osm.pbf" ] || fail "operation-area.osm.pbf manquant"
for f in relief.pmtiles config.json .relief-manifest; do
  [ ! -e "$work/out/$f" ] || fail "$f écrit sans --relief"
done
calls | grep -q '^pmtiles' && fail "pmtiles appelé sans --relief"
echo "$out" | grep -q relief && fail "la sortie parle du relief sans --relief"

# Case 2: rerun, nothing done.
: >"$log"
out=$(run)
echo "$out" | grep -q "up to date, nothing to do" || fail "relance sans effet attendue"
[ -z "$(calls)" ] || fail "relance : un outil a été appelé"

# Case 3: --relief on a box already prepared cuts only the relief.
: >"$log"
run --relief >/dev/null
calls | grep -Eq '^(osmium|tilemaker)' && fail "--relief a refait les tuiles vectorielles"
calls | grep -q "download.mapterhorn.com/download_urls.json" || fail "liste Mapterhorn non lue"
calls | grep -q -- "--maxzoom=12 https://download.mapterhorn.com/planet.pmtiles" \
  || fail "planet.pmtiles non découpé jusqu'au zoom 12"
extracted=$(calls | sed -n 's|^pmtiles extract .*mapterhorn.com/\(6-[0-9-]*\)\.pmtiles .*|\1|p' | tr '\n' ' ')
[ "$extracted" = "6-32-22 6-33-23 " ] || fail "archives régionales : '$extracted' au lieu des deux de la liste"
calls | grep -q -- "--minzoom=13 --maxzoom=15" || fail "zooms 13 à 15 non demandés"
merge=$(calls | grep '^pmtiles merge')
echo "$merge" | grep -Eq '^pmtiles merge [^ ]*/planet\.pmtiles ' || fail "planet doit venir en premier dans la fusion"
echo "$merge" | grep -q "$work/out/relief.pmtiles\$" || fail "fusion ailleurs que relief.pmtiles"
[ ! -e "$work/out/.relief-work" ] || fail "dossier de travail laissé"
grep -q '"relief": { "pmtiles": "relief.pmtiles" }' "$work/out/config.json" || fail "config.json sans le relief"
grep -q '"v3": { "mbtiles": "tiles.mbtiles" }' "$work/out/config.json" || fail "config.json sans le fond"

# Case 4: rerun with --relief, nothing done.
: >"$log"
out=$(run --relief)
echo "$out" | grep -q "up to date, nothing to do" || fail "relance --relief sans effet attendue"
[ -z "$(calls)" ] || fail "relance --relief : un outil a été appelé"

# Case 5: --relief without pmtiles on PATH stops before doing anything.
rm "$bin/pmtiles"
rm -rf "$work/out"
: >"$log"
if run --relief >/dev/null 2>&1; then fail "--relief sans pmtiles doit échouer"; fi
[ -z "$(calls)" ] || fail "sans pmtiles, un outil a été appelé"

echo ok
