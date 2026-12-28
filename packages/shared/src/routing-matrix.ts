import type { AssetTypeProfile, ZoneGeometry } from '@faufil/domain'
import { serverConfig, toOrsProfile } from '@faufil/domain'

import { matrixFailure } from './ors-failure-log'
import { type FetchLike, MATRIX_TIMEOUT_MS, defaultFetch, timedFetch } from './outbound-fetch'
import { toAvoidPolygons } from './routing'
import { planMatrixBlocks } from './routing-matrix-blocks'
import { parseCell, zeroCoincidentCells } from './routing-matrix-cells'

// ORS's matrix for the Répartition. Never throws: a failure is logged
// and `unavailable`. A `null` cell (no path, or no road within the search radius,
// docs/research/routage-moteur-ordre.md §1) becomes "non attribué"; two points at the same
// coordinates are 0 apart whatever ORS says.

export interface MatrixLocation {
	// Caller-chosen identity (a POI id, a Moyen's position…), echoed back in `keys`.
	key: string
	lat: number
	lon: number
}

export type MatrixResult =
	| {
			status: 'ok'
			// Row `i`, column `j` is the trip from `keys[i]` to `keys[j]`.
			keys: string[]
			durations: (number | null)[][]
			distances: (number | null)[][]
	  }
	// `unreachablePoint`, ORS lost one point (6099), seen with `avoid_polygons` only.
	| { status: 'unavailable'; unreachablePoint?: true }

export interface MatrixQuery {
	profile: AssetTypeProfile
	locations: MatrixLocation[]
	avoidPolygons: ZoneGeometry[]
	// Indices into `locations`, every one by default. Other cells stay `null`.
	sources?: number[]
	destinations?: number[]
}

export interface MatrixProvider {
	matrix(query: MatrixQuery): Promise<MatrixResult>
}

// ORS v9.9.0's `maximum_routes` default (sources × destinations per request): a bigger
// matrix, 50 POI and 10 Moyens say, is cut into blocks instead of raising the limit.
export const ORS_MATRIX_MAX_ROUTES = 2500

export { planMatrixBlocks }

export class OrsMatrixProvider implements MatrixProvider {
	constructor(
		private readonly baseUrl: string,
		private readonly fetchImpl: FetchLike = defaultFetch,
		private readonly maxRoutes: number = ORS_MATRIX_MAX_ROUTES,
		readonly timeoutMs: number = MATRIX_TIMEOUT_MS, // per block request
	) {}

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing, one request per block then its cells; the failure logging lives in ors-failure-log
	async matrix(query: MatrixQuery): Promise<MatrixResult> {
		const orsProfile = toOrsProfile(query.profile)
		if (!orsProfile) return { status: 'unavailable' }
		const size = query.locations.length
		if (size === 0) return { status: 'ok', keys: [], durations: [], distances: [] }

		const durations = Array.from({ length: size }, () => new Array<number | null>(size).fill(null))
		const distances = Array.from({ length: size }, () => new Array<number | null>(size).fill(null))
		const coordinates = query.locations.map((location) => [location.lon, location.lat])

		for (const block of planMatrixBlocks(size, this.maxRoutes, query.sources, query.destinations)) {
			let response: Response
			try {
				const url = `${this.baseUrl}/v2/matrix/${orsProfile}`
				response = await timedFetch(this.fetchImpl, url, this.timeoutMs, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						locations: coordinates,
						sources: block.sources,
						destinations: block.destinations,
						metrics: ['duration', 'distance'],
						options:
							query.avoidPolygons.length > 0
								? { avoid_polygons: toAvoidPolygons(query.avoidPolygons) }
								: undefined,
					}),
				})
			} catch (error) {
				return matrixFailure(orsProfile, size, error)
			}
			// A point outside the loaded graph fails the whole block (ORS 6010, HTTP 404).
			if (!response.ok) return matrixFailure(orsProfile, size, response)

			const body = (await response.json().catch(() => null)) as {
				durations?: unknown
				distances?: unknown
			} | null
			if (!Array.isArray(body?.durations) || !Array.isArray(body?.distances)) {
				return { status: 'unavailable' }
			}
			for (const [row, source] of block.sources.entries()) {
				const durationRow: unknown = body.durations[row]
				const distanceRow: unknown = body.distances[row]
				if (!Array.isArray(durationRow) || !Array.isArray(distanceRow)) {
					return { status: 'unavailable' }
				}
				for (const [column, destination] of block.destinations.entries()) {
					const durationLine = durations[source]
					const distanceLine = distances[source]
					if (durationLine) durationLine[destination] = parseCell(durationRow[column])
					if (distanceLine) distanceLine[destination] = parseCell(distanceRow[column])
				}
			}
		}
		zeroCoincidentCells(query.locations, durations, distances)
		return {
			status: 'ok',
			keys: query.locations.map((location) => location.key),
			durations,
			distances,
		}
	}
}

export const unavailableMatrixProvider: MatrixProvider = {
	async matrix(): Promise<MatrixResult> {
		return { status: 'unavailable' }
	},
}

const orsBaseUrl = serverConfig().ors.baseUrl
export const matrixProvider: MatrixProvider = orsBaseUrl
	? new OrsMatrixProvider(orsBaseUrl)
	: unavailableMatrixProvider
