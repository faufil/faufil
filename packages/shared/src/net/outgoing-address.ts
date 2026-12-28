// Which addresses the server may call on a
// client's behalf. Only public addresses go through: the check runs on the address
// itself, then on every address the name resolves to, at connection time (so a DNS
// answer that changes between a check and the connect cannot slip through). Used by
// the layer import (apps/api) and the UnifiedPush transport, so both share one list of
// refused ranges.
import type { LookupAddress } from 'node:dns'
import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { networkInterfaces } from 'node:os'

function ipv4ToNumber(ip: string): number | null {
	const parts = ip.split('.')
	if (parts.length !== 4) return null
	let value = 0
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) return null
		const n = Number(part)
		if (n > 255) return null
		value = value * 256 + n
	}
	return value
}

// [network, prefix length] — everything that is not a public unicast address.
const BLOCKED_IPV4: [string, number][] = [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 4],
	['240.0.0.0', 4],
]

function isPublicIpv4(ip: string): boolean {
	const value = ipv4ToNumber(ip)
	if (value === null) return false
	return !BLOCKED_IPV4.some(([network, bits]) => {
		const base = ipv4ToNumber(network) as number
		const size = 2 ** (32 - bits)
		return Math.floor(value / size) === Math.floor(base / size)
	})
}

// Eight 16-bit groups, or null when it is not a valid IPv6 text.
function expandIpv6(ip: string): number[] | null {
	let text = ip.toLowerCase()
	const zone = text.indexOf('%')
	if (zone !== -1) text = text.slice(0, zone)
	// A trailing dotted IPv4 stands for the last two groups.
	const lastColon = text.lastIndexOf(':')
	const tail = text.slice(lastColon + 1)
	if (tail.includes('.')) {
		const v4 = ipv4ToNumber(tail)
		if (v4 === null) return null
		text = `${text.slice(0, lastColon + 1)}${Math.floor(v4 / 65536).toString(16)}:${(v4 % 65536).toString(16)}`
	}
	const halves = text.split('::')
	if (halves.length > 2) return null
	const parse = (part: string) => (part === '' ? [] : part.split(':'))
	const head = parse(halves[0] ?? '')
	const rest = halves.length === 2 ? parse(halves[1] ?? '') : []
	const missing = 8 - head.length - rest.length
	if (halves.length === 1 ? head.length !== 8 : missing < 1) return null
	const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...rest]
	const numbers = groups.map((group) =>
		/^[0-9a-f]{1,4}$/.test(group) ? Number.parseInt(group, 16) : Number.NaN,
	)
	return numbers.some(Number.isNaN) ? null : numbers
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat table of refused IPv6 ranges (RFC 4291, 6052, 3056, 4380...); splitting it would scatter a list that must be read whole to audit.
function isPublicIpv6(ip: string): boolean {
	const groups = expandIpv6(ip)
	if (!groups) return false
	const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = groups
	const embeddedV4 = `${g6 >> 8}.${g6 & 255}.${g7 >> 8}.${g7 & 255}`
	// IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judged as the IPv4.
	if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && (g5 === 0xffff || g5 === 0)) {
		// :: and ::1 fall here too (embedded 0.0.0.0 / 0.0.0.1), both refused as IPv4.
		return isPublicIpv4(embeddedV4)
	}
	// 64:ff9b::/96 (NAT64) and 64:ff9b:1::/48 carry an IPv4 the gateway would reach.
	if (g0 === 0x64 && g1 === 0xff9b) return false
	// 2002::/16 (6to4) embeds an IPv4 too.
	if (g0 === 0x2002) return false
	if (g0 === 0x2001 && g1 === 0) return false // Teredo
	if ((g0 & 0xfe00) === 0xfc00) return false // fc00::/7 unique local
	if ((g0 & 0xffc0) === 0xfe80) return false // fe80::/10 link-local
	if ((g0 & 0xffc0) === 0xfec0) return false // fec0::/10 site-local (deprecated)
	if ((g0 & 0xff00) === 0xff00) return false // ff00::/8 multicast
	if (g0 === 0x2001 && g1 === 0x0db8) return false // documentation
	if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return false // discard prefix
	return true
}

export function isPublicIp(ip: string): boolean {
	const family = isIP(ip)
	if (family === 4) return isPublicIpv4(ip)
	if (family === 6) return isPublicIpv6(ip)
	return false
}

// The server's own addresses: a name that resolves to one of them points back at
// this very host, whatever range it is in.
function ownAddresses(): Set<string> {
	const own = new Set<string>()
	for (const addresses of Object.values(networkInterfaces())) {
		for (const entry of addresses ?? []) own.add(entry.address.toLowerCase())
	}
	return own
}

export type AddressPolicy = (ip: string) => boolean

export const publicAddressPolicy: AddressPolicy = (ip) =>
	isPublicIp(ip) && !ownAddresses().has(ip.toLowerCase())

// The refusal every caller maps to its own error (`address-refused` for the layer import,
// a failed send for the push transport).
export class OutgoingAddressRefusedError extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'OutgoingAddressRefusedError'
	}
}

function refuse(message: string): OutgoingAddressRefusedError {
	return new OutgoingAddressRefusedError(message)
}

// Syntax-level checks of an address, before any DNS: http(s) only, no
// credentials, a host that is not an obvious local name. Returns the parsed URL.
export function parseOutgoingUrl(raw: string, policy: AddressPolicy = publicAddressPolicy): URL {
	let url: URL
	try {
		url = new URL(raw)
	} catch {
		throw refuse('Adresse invalide.')
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw refuse('Seules les adresses http et https sont acceptées.')
	}
	if (url.username !== '' || url.password !== '') {
		throw refuse('Une adresse avec identifiants n’est pas acceptée.')
	}
	const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
	if (
		host === '' ||
		host === 'localhost' ||
		host.endsWith('.localhost') ||
		host.endsWith('.local')
	) {
		throw refuse('Cette adresse désigne le serveur ou le réseau local.')
	}
	if (isIP(host) !== 0 && !policy(host)) {
		throw refuse('Cette adresse désigne le serveur ou un réseau privé.')
	}
	return url
}

// Resolves every address of a name. Injectable so a test can make a name resolve to a
// private address without touching the network.
export type Resolver = (hostname: string, family?: number) => Promise<LookupAddress[]>

const systemResolver: Resolver = (hostname, family) =>
	dnsLookup(hostname, { all: true, verbatim: true, family })

// A `lookup` for http(s).request: resolves every address of the name and refuses
// the whole name when any of them is not allowed.
export function guardedLookup(policy: AddressPolicy, resolve: Resolver = systemResolver) {
	return (
		hostname: string,
		options: { all?: boolean; family?: number },
		callback: (err: Error | null, address?: string | LookupAddress[], family?: number) => void,
	) => {
		resolve(hostname, options.family).then(
			(addresses) => {
				const bad = addresses.find((entry) => !policy(entry.address))
				if (bad || addresses.length === 0) {
					return callback(refuse('Cette adresse désigne le serveur ou un réseau privé.'))
				}
				if (options.all) return callback(null, addresses)
				const first = addresses[0] as LookupAddress
				return callback(null, first.address, first.family)
			},
			(err: Error) => callback(err),
		)
	}
}
