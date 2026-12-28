// Behind a reverse proxy (Traefik on k3s, Caddy in deploy/), the socket
// peer is the proxy, so the visitor's address comes from `X-Forwarded-For`. Each proxy
// appends the address it saw, after whatever the request already carried: only the last
// `hops` entries were written by a proxy we run, the rest may be invented by the client.
// The entry `hops` places from the right is therefore the visitor. Taking the first entry
// instead let a client pick its own rate-limit key. Checked on Caddy 2.11 and Traefik 3.3
// with their default settings: both replace a client's header with the address they saw,
// and Traefik set to trust an upstream keeps it in front ("6.6.6.6, <real address>").
export function pickClientIp(
	forwardedFor: string | undefined,
	socketAddress: string | undefined,
	hops: number,
): string {
	const entries = (hops > 0 ? (forwardedFor ?? '') : '')
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean)
	if (entries.length > 0) return entries[Math.max(0, entries.length - hops)]
	return socketAddress ?? 'unknown'
}
