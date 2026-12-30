#!/bin/sh
# Écrit /config.js au démarrage du conteneur (nginx exécute /docker-entrypoint.d/*.sh).
# Les valeurs sont échappées pour que guillemets et barres obliques inverses ne cassent pas le fichier.
set -eu

target="${FAUFIL_CONFIG_FILE:-/usr/share/nginx/html/config.js}"

json_string() {
	printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'
}

api_url="$(json_string "${FAUFIL_API_URL:-}")"
map_style_url="$(json_string "${FAUFIL_MAP_STYLE_URL:-}")"
# Relief de la carte 3D : vide, Mapterhorn ; `off`, pas de 3D.
terrain_url="$(json_string "${FAUFIL_TERRAIN_URL:-}")"
# Mesure d'audience : rien n'est envoyé si l'une des deux manque.
analytics_url="$(json_string "${FAUFIL_ANALYTICS_URL:-}")"
analytics_site_id="$(json_string "${FAUFIL_ANALYTICS_SITE_ID:-}")"

printf 'window.__NAVIS_CONFIG__ = { "apiUrl": "%s", "mapStyleUrl": "%s", "terrainUrl": "%s", "analyticsUrl": "%s", "analyticsSiteId": "%s" }\n' \
	"$api_url" "$map_style_url" "$terrain_url" "$analytics_url" "$analytics_site_id" > "$target"
