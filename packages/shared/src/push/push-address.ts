// Where the server may POST a UnifiedPush notification. The address
// is a URL the phone chose, so it is held to the outgoing-address rules: a public host
// over https, checked again on every resolved address at connection time and on every
// redirect. A self-hosted ntfy is usually a private host over http (the next container,
// a machine on the local network): the host operator lists those hosts in
// UNIFIEDPUSH_ALLOWED_HOSTS, and only a listed host may be private or plain http.
import http from 'node:http'
import https from 'node:https'

import {
	OutgoingAddressRefusedError,
	type Resolver,
	guardedLookup,
	parseOutgoingUrl,
	publicAddressPolicy,
} from '../net/outgoing-address'

const MAX_REDIRECTS = 5
const DEFAULT_TIMEOUT_MS = 10_000

function hostOf(url: URL): string {
	return url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
}

// Normalises the configured list once: trimmed, lower-case, empty entries dropped.
export function normalizeAllowedHosts(hosts: readonly string[]): Set<string> {
	return new Set(hosts.map((host) => host.trim().toLowerCase()).filter(Boolean))
}

export interface CheckedPushAddress {
	url: URL
	// A listed host: reached as is, private addresses and http included.
	listed: boolean
}

// Syntax-level check, before any DNS. Throws `OutgoingAddressRefusedError`.
export function checkUnifiedPushAddress(
	raw: string,
	allowedHosts: ReadonlySet<string>,
): CheckedPushAddress {
	let url: URL
	try {
		url = new URL(raw)
	} catch {
		throw new OutgoingAddressRefusedError('Adresse invalide.')
	}
	if (allowedHosts.has(hostOf(url))) {
		// A listed host may be private or a local name (`ntfy.local`): only http(s), no
		// credentials.
		if (url.protocol !== 'http:' && url.protocol !== 'https:') {
			throw new OutgoingAddressRefusedError('Seules les adresses http et https sont acceptées.')
		}
		if (url.username !== '' || url.password !== '') {
			throw new OutgoingAddressRefusedError('Une adresse avec identifiants n’est pas acceptée.')
		}
		return { url, listed: true }
	}
	if (url.protocol !== 'https:') {
		throw new OutgoingAddressRefusedError('Seules les adresses https sont acceptées.')
	}
	return { url: parseOutgoingUrl(raw, publicAddressPolicy), listed: false }
}

export interface PushPostOptions {
	allowedHosts: ReadonlySet<string>
	// Test seam: make a name resolve to a chosen address without the network.
	resolve?: Resolver
	timeoutMs?: number
}

export interface PushPostRequest {
	headers: Record<string, string>
	body: string
}

function postOnce(
	checked: CheckedPushAddress,
	request: PushPostRequest,
	options: PushPostOptions,
	signal: AbortSignal,
): Promise<{ status: number } | { redirect: string }> {
	return new Promise((resolve, reject) => {
		const transport = checked.url.protocol === 'https:' ? https : http
		const req = transport.request(
			checked.url.toString(),
			{
				method: 'POST',
				headers: request.headers,
				signal,
				// A listed host keeps the system resolver: it may be private on purpose.
				...(checked.listed
					? {}
					: { lookup: guardedLookup(publicAddressPolicy, options.resolve) as never }),
			},
			(response) => {
				response.resume()
				const status = response.statusCode ?? 0
				const location = response.headers.location
				if (status >= 300 && status < 400 && location) {
					resolve({ redirect: new URL(location, checked.url).toString() })
				} else {
					resolve({ status })
				}
			},
		)
		req.on('error', reject)
		req.end(request.body)
	})
}

// POSTs to the address, following redirects (the same POST is replayed, each target
// checked anew). Resolves with the final HTTP status; rejects on a refused address, a
// network failure or the timeout.
export async function postToPushAddress(
	raw: string,
	request: PushPostRequest,
	options: PushPostOptions,
): Promise<number> {
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
	try {
		let current = raw
		for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
			const checked = checkUnifiedPushAddress(current, options.allowedHosts)
			const result = await postOnce(checked, request, options, controller.signal)
			if ('status' in result) return result.status
			current = result.redirect
		}
		throw new OutgoingAddressRefusedError('Trop de redirections.')
	} finally {
		clearTimeout(timer)
	}
}
