// The zone théorique of a Moyen whose position is no longer fresh: an
// ORS isochrone from its last position, else a circle of last speed × elapsed time. Kept in
// memory only. Zones interdites and dangerous POIs are not avoided: it may have entered them.
import type { PositionEstimableInput, ReachableAreaResult, ZoneGeometry } from '@faufil/domain'
import {
	isPositionEstimable,
	positionEstimateMaxMinutes,
	reachableAreaCircleRadiusMeters,
	reachableAreaStepMinutes,
	serverConfig,
	toOrsProfile,
	zoneGeometrySchema,
} from '@faufil/domain'

import { createLimiter } from './limiter'
import { isochroneFailure } from './ors-failure-log'
import { type FetchLike, REQUEST_TIMEOUT_MS, defaultFetch, timedFetch } from './outbound-fetch'
import { toAvoidPolygons } from './routing'

export { createLimiter }

export interface IsochroneQuery {
	orsProfile: string
	from: { lat: number; lon: number }
	minutes: number
	// The Zone d'accès avoids them; the zone théorique never does.
	avoidPolygons?: ZoneGeometry[]
}

// `cannotBuild`, ORS 3099, seen with `avoid_polygons` only: retry without them.
export type IsochroneResult =
	| { status: 'ok'; polygon: ZoneGeometry }
	| { status: 'unavailable'; cannotBuild?: true }

export interface IsochroneProvider {
	isochrone(query: IsochroneQuery): Promise<IsochroneResult>
}

// Same shape as `OrsRoutingProvider`: injectable `fetch`, never throws.
export class OrsIsochroneProvider implements IsochroneProvider {
	constructor(
		private readonly baseUrl: string,
		private readonly fetchImpl: FetchLike = defaultFetch,
		readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
	) {}

	async isochrone(query: IsochroneQuery): Promise<IsochroneResult> {
		const { orsProfile, minutes, avoidPolygons = [] } = query
		let response: Response
		try {
			const url = `${this.baseUrl}/v2/isochrones/${orsProfile}`
			response = await timedFetch(this.fetchImpl, url, this.timeoutMs, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					locations: [[query.from.lon, query.from.lat]],
					range: [minutes * 60],
					range_type: 'time',
					options: avoidPolygons.length
						? { avoid_polygons: toAvoidPolygons(avoidPolygons) }
						: undefined,
				}),
			})
		} catch (error) {
			return isochroneFailure(query, error)
		}
		if (!response.ok) return isochroneFailure(query, response)

		const body = (await response.json().catch(() => null)) as {
			features?: { geometry?: unknown }[]
		} | null
		const parsed = zoneGeometrySchema.safeParse(body?.features?.[0]?.geometry)
		if (!parsed.success) return isochroneFailure(query, 'no polygon in the answer')
		return { status: 'ok', polygon: parsed.data }
	}
}

export interface ReachableAreaInput extends PositionEstimableInput {
	assetId: string
	lat: number
	lon: number
	// m/s, the last position's own speed.
	speed: number | null
}

// At most this many isochrones computed by ORS at once, so opening a busy map
// cannot flood it: the others wait their turn.
const MAX_CONCURRENT_ISOCHRONES = 2

export function createReachableAreaService(provider: IsochroneProvider | null) {
	const limit = createLimiter(MAX_CONCURRENT_ISOCHRONES)
	// One entry per Moyen: its last position and step. Age only grows and a new position
	// replaces the old one, so an older entry would never be asked for again.
	const cache = new Map<string, { key: string; result: Promise<IsochroneResult> }>()

	function isochrone(ors: IsochroneProvider, assetId: string, key: string, query: IsochroneQuery) {
		const cached = cache.get(assetId)
		if (cached?.key === key) return cached.result
		const result = limit(() => ors.isochrone(query))
		cache.set(assetId, { key, result })
		// A failure is not kept: the next request asks ORS again.
		result.then((outcome) => {
			if (outcome.status !== 'ok' && cache.get(assetId)?.result === result) cache.delete(assetId)
		})
		return result
	}

	return {
		async compute(input: ReachableAreaInput): Promise<ReachableAreaResult> {
			if (!isPositionEstimable(input)) {
				return { status: 'none' }
			}
			const ageMs = input.now.getTime() - input.lastCapturedAt.getTime()
			const orsProfile = toOrsProfile(input.profile)
			if (provider && orsProfile) {
				const maxMinutes = positionEstimateMaxMinutes(input)
				const minutes = reachableAreaStepMinutes(ageMs, maxMinutes)
				const key = `${input.lastCapturedAt.getTime()}|${input.lat}|${input.lon}|${orsProfile}|${minutes}`
				const outcome = await isochrone(provider, input.assetId, key, {
					orsProfile,
					from: { lat: input.lat, lon: input.lon },
					minutes,
				})
				if (outcome.status === 'ok') return { status: 'ok', polygon: outcome.polygon, minutes }
			}
			const radiusMeters = reachableAreaCircleRadiusMeters(input.speed, ageMs)
			return radiusMeters === null ? { status: 'none' } : { status: 'circle', radiusMeters }
		},
	}
}

const orsBaseUrl = serverConfig().ors.baseUrl
export const reachableAreaService = createReachableAreaService(
	orsBaseUrl ? new OrsIsochroneProvider(orsBaseUrl) : null,
)
