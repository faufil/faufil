import type { InstanceConfigResult } from './server-profile-custom'

const INSTANCE_CONFIG_TIMEOUT_MS = 8000

// The same check on an address already normalized (a join link's, box included).
export async function fetchInstanceConfigAt(
	apiUrl: string,
	fetchImpl: typeof fetch = fetch,
): Promise<InstanceConfigResult> {
	let body: unknown
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), INSTANCE_CONFIG_TIMEOUT_MS)
	try {
		const res = await fetchImpl(`${apiUrl}/instance-config`, { signal: controller.signal })
		if (!res.ok) return { ok: false, reason: 'not-navis' }
		body = await res.json()
	} catch (error) {
		// A body that is not JSON means a server answered: not ours.
		return { ok: false, reason: error instanceof SyntaxError ? 'not-navis' : 'unreachable' }
	} finally {
		clearTimeout(timer)
	}
	const parsed = body as { service?: unknown; webOrigin?: unknown; mapStyleUrl?: unknown } | null
	if (parsed?.service !== 'faufil' || typeof parsed.webOrigin !== 'string' || !parsed.webOrigin) {
		return { ok: false, reason: 'not-navis' }
	}
	return {
		ok: true,
		config: {
			webOrigin: parsed.webOrigin,
			mapStyleUrl:
				typeof parsed.mapStyleUrl === 'string' && parsed.mapStyleUrl ? parsed.mapStyleUrl : null,
		},
	}
}
