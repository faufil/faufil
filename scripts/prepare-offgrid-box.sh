#!/usr/bin/env bash
# Prepares what an off-grid box carries: a Périmètre's OSM extract
# (for the `ors` Compose service) and its matching vector tiles (for the `tileserver`
# Compose service), from ONE invocation, run before deployment on a machine with
# internet — the box itself never downloads anything at Périmètre-declare time (the
# reasoning: automatic reconstruction on the box is either useless,
# on the France-wide managed tier, or impossible, off-grid).
#
# Requires `osmium` (osmium-tool) and `tilemaker` on PATH — neither ships with this
# repo, both are system packages: `apt install osmium-tool tilemaker` on Debian 12 or
# Ubuntu 24.04 (Homebrew has no tilemaker). Tiles follow the OpenMapTiles schema,
# the one tileserver-gl's bundled style reads, from the profile the package installs in
# /usr/share/doc/tilemaker/examples. TILEMAKER_CONFIG and TILEMAKER_PROCESS point
# elsewhere (a tilemaker built from source keeps them in resources/).
#
# `--relief` also cuts the relief of the 3D map from Mapterhorn's archives, with
# `pmtiles` (go-pmtiles, https://github.com/protomaps/go-pmtiles/releases) and `curl`.
set -euo pipefail
# No `cd` to the repo root here (unlike check-migrations.sh) — this script takes a
# `--source` path the caller may give relative to *their own* cwd, and changing cwd
# before parsing args would silently resolve it against the wrong directory. Only the
# default `--out` is repo-root-anchored, to match docker-compose.yml's `./offgrid-box-data`
# bind mount for the `tileserver` service.
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

usage() {
  cat <<'EOF'
Usage: scripts/prepare-offgrid-box.sh --source <upstream.osm.pbf> \
  --west <deg> --south <deg> --east <deg> --north <deg> [--out <dir>] [--relief]

  --source  Upstream regional/national .osm.pbf to cut from (Geofabrik, BBBike…).
            Not fetched by this script — download it yourself first.
  --west/--south/--east/--north
            The Périmètre's four bounds, decimal degrees — read them off
            `operation.get` for the target Opération, or type them by hand.
  --out     Output directory (default: ./offgrid-box-data — docker-compose.yml's
            `tileserver` service already bind-mounts this directory as-is; the OSM
            extract still needs a manual `docker compose cp` into the `ors` service's
            named volume, see docs/deploy/off-grid-box-prep.md).
  --relief  Also cut the relief of the 3D map (Mapterhorn, zoom 0 to 15) and serve it
            from the same tileserver. Needs `pmtiles` and `curl`.

Produces, inside --out:
  operation-area.osm.pbf   the Périmètre's OSM extract, for ors
  tiles.mbtiles            the Périmètre's vector tiles, for tileserver
  .manifest                records the inputs that produced the above — a rerun with
                            the exact same --source/bbox is a no-op.
With --relief, also:
  relief.pmtiles           the relief, served at /data/relief/{z}/{x}/{y}.webp
  config.json              tells tileserver to serve both files (alone, it serves
                            the first one it finds)
  .relief-manifest         the bbox the relief was cut for
EOF
}

OUT="$REPO_ROOT/offgrid-box-data"
SOURCE=""
WEST="" SOUTH="" EAST="" NORTH=""
RELIEF=0

while [ $# -gt 0 ]; do
  case "$1" in
    --source) SOURCE="$2"; shift 2 ;;
    --west) WEST="$2"; shift 2 ;;
    --south) SOUTH="$2"; shift 2 ;;
    --east) EAST="$2"; shift 2 ;;
    --north) NORTH="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --relief) RELIEF=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument: $1" >&2; usage >&2; exit 1 ;;
  esac
done

if [ -z "$SOURCE" ] || [ -z "$WEST" ] || [ -z "$SOUTH" ] || [ -z "$EAST" ] || [ -z "$NORTH" ]; then
  echo "FAIL: --source, --west, --south, --east and --north are all required." >&2
  usage >&2
  exit 1
fi
if [ ! -f "$SOURCE" ]; then
  echo "FAIL: source extract not found: $SOURCE" >&2
  exit 1
fi

# Same sanity a Périmètre must already satisfy at the contract level
# (operationPerimeterSchema, packages/domain/src/operation.ts) — re-checked here
# because this script's bbox is typed by hand and never actually passes through that
# schema. Not a re-implementation of the continental/degenerate guard-rails
# (a separate, narrower check) — only the two structural refinements every Périmètre
# must satisfy regardless.
awk -v w="$WEST" -v s="$SOUTH" -v e="$EAST" -v n="$NORTH" 'BEGIN {
  if (w < -180 || w > 180 || e < -180 || e > 180) { print "FAIL: west/east must be within [-180, 180]"; exit 1 }
  if (s < -90 || s > 90 || n < -90 || n > 90) { print "FAIL: south/north must be within [-90, 90]"; exit 1 }
  if (w >= e) { print "FAIL: west must be less than east"; exit 1 }
  if (s >= n) { print "FAIL: south must be less than north"; exit 1 }
}' || exit 1

TOOLS="osmium tilemaker"
if [ "$RELIEF" = 1 ]; then TOOLS="$TOOLS pmtiles curl"; fi
for tool in $TOOLS; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "FAIL: $tool not found on PATH — see this script's header for install pointers." >&2
    exit 1
  fi
done

TILEMAKER_CONFIG="${TILEMAKER_CONFIG:-/usr/share/doc/tilemaker/examples/config-openmaptiles.json}"
TILEMAKER_PROCESS="${TILEMAKER_PROCESS:-/usr/share/doc/tilemaker/examples/process-openmaptiles.lua}"
for f in "$TILEMAKER_CONFIG" "$TILEMAKER_PROCESS"; do
  if [ ! -f "$f" ]; then
    echo "FAIL: tilemaker OpenMapTiles profile not found: $f — set TILEMAKER_CONFIG and TILEMAKER_PROCESS." >&2
    exit 1
  fi
done

mkdir -p "$OUT"

MANIFEST="$OUT/.manifest"
SOURCE_REAL="$(cd "$(dirname "$SOURCE")" && pwd)/$(basename "$SOURCE")"
# Portable stat (BSD/macOS vs GNU) for size+mtime — the same two-flavour split
# already handled elsewhere in this repo's tooling for exactly this reason.
if stat -f %z "$SOURCE_REAL" >/dev/null 2>&1; then
  SOURCE_SIZE=$(stat -f %z "$SOURCE_REAL")
  SOURCE_MTIME=$(stat -f %m "$SOURCE_REAL")
else
  SOURCE_SIZE=$(stat -c %s "$SOURCE_REAL")
  SOURCE_MTIME=$(stat -c %Y "$SOURCE_REAL")
fi

NEW_MANIFEST="SOURCE=$SOURCE_REAL
SOURCE_SIZE=$SOURCE_SIZE
SOURCE_MTIME=$SOURCE_MTIME
WEST=$WEST
SOUTH=$SOUTH
EAST=$EAST
NORTH=$NORTH"

VECTOR_UP_TO_DATE=0
if [ -f "$MANIFEST" ] && [ -f "$OUT/operation-area.osm.pbf" ] && [ -f "$OUT/tiles.mbtiles" ] \
  && [ "$(cat "$MANIFEST")" = "$NEW_MANIFEST" ]; then
  VECTOR_UP_TO_DATE=1
fi

# The relief has its own manifest: adding --relief to a box already prepared does
# not redo the vector tiles, and leaving it out changes nothing.
RELIEF_MANIFEST="$OUT/.relief-manifest"
# The 3D map's DEM source stops there (apps/command/src/lib/map-terrain.ts).
RELIEF_MAXZOOM=15
NEW_RELIEF_MANIFEST="WEST=$WEST
SOUTH=$SOUTH
EAST=$EAST
NORTH=$NORTH
MAXZOOM=$RELIEF_MAXZOOM"
RELIEF_UP_TO_DATE=1
if [ "$RELIEF" = 1 ]; then
  if [ ! -f "$RELIEF_MANIFEST" ] || [ ! -f "$OUT/relief.pmtiles" ] || [ ! -f "$OUT/config.json" ] \
    || [ "$(cat "$RELIEF_MANIFEST")" != "$NEW_RELIEF_MANIFEST" ]; then
    RELIEF_UP_TO_DATE=0
  fi
fi

if [ "$VECTOR_UP_TO_DATE" = 1 ] && [ "$RELIEF_UP_TO_DATE" = 1 ]; then
  echo "prepare-offgrid-box: up to date, nothing to do ($OUT)"
  exit 0
fi

MAPTERHORN_URL="${MAPTERHORN_URL:-https://download.mapterhorn.com}"

# The zoom-6 tiles a bbox touches, as `6-<x>-<y>` (Web Mercator, latitude clamped).
zoom6_tiles() {
  awk -v w="$WEST" -v s="$SOUTH" -v e="$EAST" -v n="$NORTH" '
    function clamp(lat) { return lat > 85.0511 ? 85.0511 : (lat < -85.0511 ? -85.0511 : lat) }
    function tx(lon,  x) { x = int((lon + 180) / 360 * 64); return x > 63 ? 63 : x }
    function ty(lat,  r, y) {
      r = clamp(lat) * 3.141592653589793 / 180
      y = int((1 - log(sin(r) / cos(r) + 1 / cos(r)) / 3.141592653589793) / 2 * 64)
      return y > 63 ? 63 : y
    }
    BEGIN { for (x = tx(w); x <= tx(e); x++) for (y = ty(n); y <= ty(s); y++) print "6-" x "-" y }'
}

# Mapterhorn keeps its data in two parts: planet.pmtiles up to zoom 12, then one archive
# per zoom-6 tile from zoom 13, with none over the open sea. Each part is cut to the bbox,
# then all are merged: they never overlap, which is what `pmtiles merge` asks.
prepare_relief() {
  local work="$OUT/.relief-work" tile parts
  rm -rf "$work"
  mkdir -p "$work"
  echo "prepare-offgrid-box: listing Mapterhorn's archives ($MAPTERHORN_URL)"
  curl -fsS "$MAPTERHORN_URL/download_urls.json" -o "$work/download_urls.json"

  echo "prepare-offgrid-box: cutting relief, zoom 0-12"
  pmtiles extract --bbox="$WEST,$SOUTH,$EAST,$NORTH" --maxzoom=12 \
    "$MAPTERHORN_URL/planet.pmtiles" "$work/planet.pmtiles"
  # Planet first: the merged archive takes its metadata from the first input.
  parts="$work/planet.pmtiles"
  for tile in $(zoom6_tiles); do
    grep -Eq "\"name\": *\"$tile\.pmtiles\"" "$work/download_urls.json" || continue
    echo "prepare-offgrid-box: cutting relief, zoom 13-$RELIEF_MAXZOOM, from $tile.pmtiles"
    pmtiles extract --bbox="$WEST,$SOUTH,$EAST,$NORTH" --minzoom=13 --maxzoom="$RELIEF_MAXZOOM" \
      "$MAPTERHORN_URL/$tile.pmtiles" "$work/$tile.pmtiles"
    parts="$parts $work/$tile.pmtiles"
  done

  echo "prepare-offgrid-box: merging relief → $OUT/relief.pmtiles"
  rm -f "$OUT/relief.pmtiles"
  # shellcheck disable=SC2086 # one word per part; $OUT holds no space in practice
  pmtiles merge $parts "$OUT/relief.pmtiles"
  rm -rf "$work"

  # Without a config file, tileserver serves the first .mbtiles or .pmtiles of /data and
  # nothing else. This one names both, with the style and fonts its automatic mode takes
  # from the image itself.
  cat > "$OUT/config.json" <<'JSON'
{
  "options": {
    "paths": {
      "root": "/usr/src/app/node_modules/tileserver-gl-styles",
      "fonts": "fonts",
      "styles": "styles",
      "mbtiles": "/data",
      "pmtiles": "/data"
    }
  },
  "styles": {
    "basic-preview": { "style": "basic-preview/style.json" }
  },
  "data": {
    "v3": { "mbtiles": "tiles.mbtiles" },
    "relief": { "pmtiles": "relief.pmtiles" }
  }
}
JSON
  printf '%s' "$NEW_RELIEF_MANIFEST" > "$RELIEF_MANIFEST"
}

if [ "$VECTOR_UP_TO_DATE" = 0 ]; then
  echo "prepare-offgrid-box: cutting OSM extract → $OUT/operation-area.osm.pbf"
  osmium extract -b "$WEST,$SOUTH,$EAST,$NORTH" "$SOURCE_REAL" -o "$OUT/operation-area.osm.pbf" --overwrite

  echo "prepare-offgrid-box: generating vector tiles → $OUT/tiles.mbtiles"
  # Cut from the already-clipped extract above, not the (larger) upstream source — the
  # tiles and the OSM extract are then guaranteed the exact same extent by construction,
  # rather than two independent bbox computations that could drift.
  rm -f "$OUT/tiles.mbtiles"
  tilemaker --input "$OUT/operation-area.osm.pbf" \
    --output "$OUT/tiles.mbtiles" \
    --bbox "$WEST,$SOUTH,$EAST,$NORTH" \
    --config "$TILEMAKER_CONFIG" \
    --process "$TILEMAKER_PROCESS"

  printf '%s' "$NEW_MANIFEST" > "$MANIFEST"
fi

if [ "$RELIEF_UP_TO_DATE" = 0 ]; then
  prepare_relief
fi

cat <<EOF
prepare-offgrid-box: done.

  $OUT/tiles.mbtiles           → read by the tileserver service as is.
  $OUT/operation-area.osm.pbf  → copy it into the ors service (self-hosted install):
      docker cp $OUT/operation-area.osm.pbf navis-ors-1:/home/ors/files/operation-area.osm.pbf
      docker restart navis-ors-1

Then set ORS_COVERAGE_EXTENT=$WEST,$SOUTH,$EAST,$NORTH in deploy/.env. Full procedure:
the "Options" page of the self-hosting guide.
EOF
if [ "$RELIEF" = 1 ]; then
  cat <<EOF

  $OUT/relief.pmtiles          → the relief of the 3D map, which tileserver serves at
     /data/relief/{z}/{x}/{y}.webp once restarted (it reads $OUT/config.json at start).
     Set FAUFIL_TERRAIN_URL to that address in deploy/.env.
EOF
fi
