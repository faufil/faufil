#!/usr/bin/env bash
# Protection headers of the command app and of the doc, read on a real nginx at the
# version of each image. Every file a Dockerfile copies under /etc/nginx is mounted at the
# same place, so a COPY missing from the Dockerfile fails here too.
# Needs Docker. Run: bash scripts/nginx-headers.test.sh
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
# Under the repository, not in /tmp: colima only shares the home directory with Docker.
work="$(mktemp -d "$repo/.nginx-headers-test.XXXXXX")"
containers=()
cleanup() {
	for c in "${containers[@]:-}"; do
		[ -n "$c" ] && docker rm -f "$c" >/dev/null 2>&1 || true
	done
	rm -rf "$work"
}
trap cleanup EXIT

fail() {
	echo "FAIL: $1" >&2
	exit 1
}

# start <app>: nginx with the files apps/<app>/Dockerfile puts under /etc/nginx, and a
# throwaway site. Sets $container.
start() {
	local app=$1 dockerfile="$repo/apps/$1/Dockerfile" image root="$work/$1" mounts=()
	image="$(awk '$1 == "FROM" && $2 ~ /^nginx:/ { print $2 }' "$dockerfile")"
	[ -n "$image" ] || fail "pas d'image nginx dans $dockerfile"
	mkdir -p "$root"
	echo '<!doctype html><title>t</title>' >"$root/index.html"
	echo 'window.__CONFIG__ = {}' >"$root/config.js"
	echo 'User-agent: *' >"$root/robots.txt"
	echo 'introuvable' >"$root/404.html"
	while read -r src dest; do
		mounts+=(-v "$repo/$src:$dest:ro")
	done < <(awk '$1 == "COPY" && $2 ~ /^apps\// && $3 ~ /^\/etc\/nginx\// { print $2, $3 }' "$dockerfile")
	[ "${#mounts[@]}" -gt 0 ] || fail "$dockerfile ne copie rien sous /etc/nginx"
	container="$(docker run -d "${mounts[@]}" -v "$root:/usr/share/nginx/html:ro" "$image")"
	containers+=("$container")
	for _ in $(seq 1 50); do
		docker exec "$container" curl -fsS -o /dev/null http://127.0.0.1/robots.txt 2>/dev/null && return 0
		sleep 0.2
	done
	docker logs "$container" >&2 || true
	fail "nginx ne démarre pas avec la configuration de apps/$app"
}

# headers <path> [user agent]: the response headers, one per line, names in lower case.
headers() {
	docker exec "$container" curl -sS -o /dev/null -D - -A "${2:-test}" "http://127.0.0.1$1" \
		| tr -d '\r' | awk -F': ' 'NF > 1 { $1 = tolower($1) } { print }' OFS=': '
}

# has <path> <headers> <line>: one header line, exactly as written (name in lower case).
has() {
	grep -qxF -- "$3" <<<"$2" || fail "$1 : « $3 » attendu, reçu :
$2"
}

# starts <path> <headers> <start of a line>: e.g. a header whose value is long.
starts() {
	grep -qF -- "$3" < <(cut -c1-"${#3}" <<<"$2") || fail "$1 : une ligne « $3… » attendue, reçu :
$2"
}

# lacks <path> <headers> <text>: no line contains it.
lacks() {
	if grep -qi -- "$3" <<<"$2"; then
		fail "$1 : « $3 » ne doit pas être envoyé, reçu :
$2"
	fi
}

simple_headers() {
	has "$1" "$2" 'x-content-type-options: nosniff'
	has "$1" "$2" 'referrer-policy: strict-origin-when-cross-origin'
	has "$1" "$2" 'server: nginx'
}

no_frame() {
	has "$1" "$2" "content-security-policy: frame-ancestors 'none'"
	has "$1" "$2" 'x-frame-options: DENY'
}

# --- Command app ---
start command

for path in / /operations/abc /config.js /oauth/consent /OAuth/Consent/ /invitations/x; do
	h="$(headers "$path")"
	simple_headers "$path" "$h"
	no_frame "$path" "$h"
	starts "$path" "$h" 'content-security-policy-report-only: '
done

# A public link may be shown in a frame on purpose: no frame-ancestors, no X-Frame-Options.
h="$(headers /p/x)"
simple_headers /p/x "$h"
starts /p/x "$h" 'content-security-policy-report-only: '
lacks /p/x "$h" 'content-security-policy:'
lacks /p/x "$h" 'x-frame-options:'
lacks /p/x "$h" 'frame-ancestors'

# The location blocks with their own add_header keep their own headers.
has /config.js "$(headers /config.js)" 'cache-control: no-store'
h="$(headers /oauth/consent)"
has /oauth/consent "$h" 'cache-control: no-store'
has /oauth/consent "$h" 'x-robots-tag: noindex'
has /invitations/x "$(headers /invitations/x)" 'x-robots-tag: noindex'

# A refused AI crawler gets the same headers on its 403.
h="$(headers / GPTBot)"
starts "/ (GPTBot)" "$h" 'HTTP/1.1 403'
simple_headers "/ (GPTBot)" "$h"

# --- Doc ---
start docs

for case in '/ 200' '/en/app-pc/x 301' '/introuvable 404'; do
	read -r path code <<<"$case"
	h="$(headers "$path")"
	starts "$path" "$h" "HTTP/1.1 $code"
	simple_headers "$path" "$h"
	no_frame "$path" "$h"
done

echo "OK : en-têtes de protection de l'App Coordination et de la doc"
