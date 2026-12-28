import type { AssetTypeProfile, ZoneGeometry } from '@faufil/domain'
import { serverConfig, toOrsProfile } from '@faufil/domain'

import { type FetchLike, REQUEST_TIMEOUT_MS, defaultFetch, timedFetch } from './outbound-fetch'
import { toAvoidPolygons } from './routing'
import { type RouteViaLeg, splitIntoLegs } from './routing-via-legs'

// ORS directions through several points, one leg per consecutive pair. Never
// throws, like `OrsRoutingProvider`. `not_found`: some leg has no path (ORS won't say which).

export type { RouteViaLeg }

export type RouteViaResult =
	| { status: 'ok'; legs: RouteViaLeg[] }
	| { status: 'not_found' }
	| { status: 'unavailable' }

export interface RouteViaQuery {
	profile: AssetTypeProfile
	points: { lat: number; lon: number }[] // at least two
	avoidPolygons: ZoneGeometry[]
}

export interface RouteViaProvider {
	routeVia(query: RouteViaQuery): Promise<RouteViaResult>
}

// ORS's `ors.endpoints.routing.maximum_way_points` default.
export const ORS_MAX_WAY_POINTS = 50

export class OrsRouteViaProvider implements RouteViaProvider {
	constructor(
		private readonly baseUrl: string,
		private readonly fetchImpl: FetchLike = defaultFetch,
		readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
	) {}

	async routeVia(query: RouteViaQuery): Promise<RouteViaResult> {
		const orsProfile = toOrsProfile(query.profile)
		if (!orsProfile) return { status: 'unavailable' }

		const legs: RouteViaLeg[] = []
		// Consecutive requests share their boundary point, so no leg is lost.
		for (let start = 0; start < query.points.length - 1; start += ORS_MAX_WAY_POINTS - 1) {
			const points = query.points.slice(start, start + ORS_MAX_WAY_POINTS)
			const result = await this.request(query.profile, orsProfile, points, query.avoidPolygons)
			if (result.status !== 'ok') return result
			legs.push(...result.legs)
		}
		return { status: 'ok', legs }
	}

	private async request(
		profile: AssetTypeProfile,
		orsProfile: string,
		points: RouteViaQuery['points'],
		avoidPolygons: ZoneGeometry[],
	): Promise<RouteViaResult> {
		let response: Response
		try {
			const url = `${this.baseUrl}/v2/directions/${orsProfile}/geojson`
			response = await timedFetch(this.fetchImpl, url, this.timeoutMs, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					coordinates: points.map((point) => [point.lon, point.lat]),
					elevation: true,
					options:
						avoidPolygons.length > 0
							? { avoid_polygons: toAvoidPolygons(avoidPolygons) }
							: undefined,
				}),
			})
		} catch {
			return { status: 'unavailable' }
		}
		if (response.status === 404) return { status: 'not_found' }
		if (!response.ok) return { status: 'unavailable' }

		const legs = splitIntoLegs(await response.json().catch(() => null), profile, points.length)
		return legs ? { status: 'ok', legs } : { status: 'unavailable' }
	}
}

export const unavailableRouteViaProvider: RouteViaProvider = {
	async routeVia(): Promise<RouteViaResult> {
		return { status: 'unavailable' }
	},
}

const orsBaseUrl = serverConfig().ors.baseUrl
export const routeViaProvider: RouteViaProvider = orsBaseUrl
	? new OrsRouteViaProvider(orsBaseUrl)
	: unavailableRouteViaProvider
