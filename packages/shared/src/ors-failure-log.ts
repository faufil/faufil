// A failed ORS matrix leaves one server log line: profile, number of points, HTTP
// status, ORS code and message. Without it, finding why « Nouveau routage » said nothing
// useful meant replaying the request against ORS by hand.
//
// ORS messages can quote a coordinate (6010: "…of coordinate 0: 2.35 48.85"), so every
// decimal number is masked: no position of a Moyen or a POI reaches the logs.
import type { IsochroneQuery } from './reachable-area'

const maskCoordinates = (text: string) => text.replace(/-?\d+[.,]\d+/g, '…')

async function describeResponse(response: Response): Promise<{ text: string; code: unknown }> {
	const body = (await response.json().catch(() => null)) as {
		error?: { code?: unknown; message?: unknown } | string
	} | null
	const error = body?.error ?? undefined
	const code = typeof error === 'object' ? error.code : undefined
	const message = typeof error === 'object' ? error.message : error
	const parts = [`HTTP ${response.status}`]
	if (typeof code === 'number' || typeof code === 'string') parts.push(`code ${code}`)
	if (typeof message === 'string' && message) parts.push(maskCoordinates(message))
	return { text: parts.join(', '), code }
}

function describeThrown(error: unknown): string {
	return `unreachable (${maskCoordinates(error instanceof Error ? error.message : String(error))})`
}

// `cause` is either the error response ORS sent back or what `fetch` threw. ORS's
// 6099 ("Some target nodes could not be found") is flagged, the caller may retry differently.
export async function matrixFailure(orsProfile: string, points: number, cause: unknown) {
	const described = cause instanceof Response ? await describeResponse(cause) : null
	const detail = described?.text ?? describeThrown(cause)
	console.error(`[routing] ORS matrix failed, ${orsProfile}, ${points} points: ${detail}`)
	return described?.code === 6099
		? { status: 'unavailable' as const, unreachablePoint: true as const }
		: { status: 'unavailable' as const }
}

// Same line for a failed isochrone; `cause` can also be a short reason.
export async function isochroneFailure(query: IsochroneQuery, cause: unknown) {
	const { orsProfile, minutes, avoidPolygons = [] } = query
	const described = cause instanceof Response ? await describeResponse(cause) : null
	const detail = described?.text ?? (typeof cause === 'string' ? cause : describeThrown(cause))
	console.error(`[routing] ORS isochrone failed, ${orsProfile}, ${minutes} min: ${detail}`)
	// With zones to avoid, ORS's 3099 ("Unable to build an isochrone map") is flagged.
	const cannotBuild = avoidPolygons.length > 0 && described?.code === 3099
	return { status: 'unavailable' as const, ...(cannotBuild && { cannotBuild }) }
}
