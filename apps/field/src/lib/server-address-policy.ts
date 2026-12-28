// The release APK allows plain HTTP everywhere except the project's own domains
// (android/app/src/main/res/xml/network_security_config.xml): Android can't scope it to
// "local addresses", and the box's address changes with every deployment. This is the
// other half: the app itself only lets the "Boîtier local" profile speak plain HTTP to a
// host on the local network. Any other address needs `https://`.

// The private, link-local and loopback IPv4 ranges, as [first octet, second-octet range].
const LOCAL_IPV4_RANGES: ReadonlyArray<readonly [number, number, number]> = [
	[10, 0, 255],
	[172, 16, 31],
	[192, 168, 168],
	[169, 254, 254],
	[127, 0, 255],
]

function parseIpv4(host: string): number[] | null {
	const parts = host.split('.')
	if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null
	const octets = parts.map(Number)
	return octets.every((octet) => octet <= 255) ? octets : null
}

// Dot-separated labels of letters, digits and dashes only. Anything else (`#`, `?`, `@`,
// `/`, a space) means the URL parser would call a different host than the one checked here:
// `http://evil.com#.local` ends in `.local` but goes to evil.com.
const HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)*$/

export function isLocalHost(host: string): boolean {
	const lower = host.trim().toLowerCase()
	if (!HOSTNAME.test(lower)) return false
	if (lower === 'localhost' || lower.endsWith('.local')) return true
	const octets = parseIpv4(lower)
	if (!octets) return false
	const [first, second] = octets
	return LOCAL_IPV4_RANGES.some(([a, low, high]) => first === a && second >= low && second <= high)
}

// `apiUrl` is a normalized `scheme://host:port` (normalizeServerAddress). A host with any
// character outside a hostname doesn't match, and an unmatched `http://` URL is refused.
function splitApiUrl(apiUrl: string): { scheme: string; host: string } | null {
	const match = apiUrl.match(/^(https?):\/\/([a-z0-9.-]+)(?::\d+)?$/i)
	return match ? { scheme: match[1].toLowerCase(), host: match[2] } : null
}

// True when an off-grid API URL would send plain HTTP to a host outside the local network.
export function isRefusedPlainHttp(apiUrl: string): boolean {
	const parts = splitApiUrl(apiUrl)
	if (!parts) return /^http:\/\//i.test(apiUrl)
	return parts.scheme === 'http' && !isLocalHost(parts.host)
}

// Never lets a refused URL through: a public address saved by an older version (or edited outside
// the picker) is upgraded to HTTPS instead of being called in plain text.
export function enforceOffgridScheme(apiUrl: string): string {
	return isRefusedPlainHttp(apiUrl) ? apiUrl.replace(/^http:\/\//i, 'https://') : apiUrl
}
