import { fetchInstanceConfigAt } from './instance-config-fetch'
import { DEFAULT_STREETS_STYLE_URL } from './map-styles'
import type { ServerProfile } from './server-profile'

// "Mon serveur": an instance on the internet that follows `deploy/` (its own
// domain, real TLS). Unlike the box it asks the instance itself for the App PC origin and
// the basemap style (`GET /instance-config`) instead of guessing them, so the profile
// carries what the instance announced; `fetchInstanceConfig` below gets it before the
// profile is ever saved.
export interface InstanceConfig {
	webOrigin: string
	mapStyleUrl: string | null
}

export function buildCustomProfile(address: string, config: InstanceConfig): ServerProfile {
	return {
		id: 'custom',
		label: CUSTOM_LABEL,
		apiUrl: normalizeCustomAddress(address) ?? address.trim(),
		requestOrigin: config.webOrigin,
		mapStyleUrl: config.mapStyleUrl || DEFAULT_STREETS_STYLE_URL,
	}
}

export const CUSTOM_LABEL = 'Mon serveur'

// `https://` is the only scheme: a bare host gets it, an explicit `http://` is refused
// (null), a trailing slash is dropped. A port is kept as typed, never defaulted.
export function normalizeCustomAddress(input: string): string | null {
	const trimmed = input.trim().replace(/\/+$/, '')
	if (!trimmed || /^http:\/\//i.test(trimmed)) return null
	const withScheme = /^https:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
	try {
		const url = new URL(withScheme)
		return url.pathname === '/' && !url.search ? `${url.protocol}//${url.host}` : null
	} catch {
		return null
	}
}

export type InstanceConfigResult =
	| { ok: true; config: InstanceConfig }
	| { ok: false; reason: 'invalid-address' | 'unreachable' | 'not-navis' }

// Asks the address for its `/instance-config` and tells apart "nothing answers there"
// (unreachable) from "something answers but it is not a Faufil API" (not-navis).
export async function fetchInstanceConfig(
	address: string,
	fetchImpl: typeof fetch = fetch,
): Promise<InstanceConfigResult> {
	const apiUrl = normalizeCustomAddress(address)
	if (!apiUrl) return { ok: false, reason: 'invalid-address' }
	return fetchInstanceConfigAt(apiUrl, fetchImpl)
}
