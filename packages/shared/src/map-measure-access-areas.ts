// The Zone d'accès of « Mesurer », where each Moyen can go from now
// on, avoiding the Zones interdites and the dangerous POIs. Read only, like the rest of the
// measuring tools. Not the zone théorique (`reachable-area.ts`), which avoids
// nothing and has its own queue: a measurement never delays the search for a lost Moyen.
import { db, sql } from '@faufil/db'
import {
	type AssetTypeProfile,
	type MapMeasureAccessAreasInput,
	type MapMeasureAccessAreasResult,
	type MapMeasureArea,
	type MapMeasureAreaGeometry,
	type MapMeasureAssetAreas,
	type ZoneGeometry,
	mapMeasureAreaGeometrySchema,
	serverConfig,
	toOrsProfile,
} from '@faufil/domain'

import { loadAvoid, loadPlacedAssets } from './map-measure'
import { type AreaTicket, createAccessAreaCache, settleWithin } from './map-measure-area-cache'
import { type IsochroneProvider, OrsIsochroneProvider } from './reachable-area'

const orsBaseUrl = serverConfig().ors.baseUrl
export const accessAreaIsochroneProvider: IsochroneProvider = orsBaseUrl
	? new OrsIsochroneProvider(orsBaseUrl)
	: { isochrone: async () => ({ status: 'unavailable' }) }

// A request never holds its connection longer: what is not ready answers `pending`.
export const ACCESS_AREA_WAIT_MS = 10_000

// A Moyen keeps its zone while it moves less than this.
const sameAreaMeters = (profile: AssetTypeProfile) => (profile === 'pedestrian' ? 100 : 300)

// Through the exported provider at each call, so a test can stand in for ORS.
const cache = createAccessAreaCache({
	provider: { isochrone: (query) => accessAreaIsochroneProvider.isochrone(query) },
})

export function clearAccessAreaCache() {
	cache.clear()
}

// The zones joined by PostGIS: MapLibre cannot join polygons that overlap.
export async function unionOfAreas(
	polygons: ZoneGeometry[],
): Promise<MapMeasureAreaGeometry | null> {
	if (polygons.length <= 1) return polygons[0] ?? null
	const result = await db.execute<{ geometry: unknown }>(sql`
		select ST_AsGeoJSON(ST_CollectionExtract(ST_Union(ST_MakeValid(ST_GeomFromGeoJSON(area))), 3), 6)::json
			as geometry
		from json_array_elements_text(${JSON.stringify(polygons)}::json) as area`)
	const parsed = mapMeasureAreaGeometrySchema.safeParse(result.rows[0]?.geometry)
	return parsed.success ? parsed.data : null
}

function areaOf(minutes: MapMeasureArea['minutes'], ticket: AreaTicket): MapMeasureArea {
	const outcome = ticket.settled()
	if (!outcome || outcome.status === 'abandoned') return { minutes, status: 'pending' }
	if (outcome.status === 'unavailable') return { minutes, status: 'unavailable' }
	const { polygon, avoidIgnored } = outcome
	return { minutes, status: 'ok', polygon, avoidIgnored, positionAt: ticket.positionAt }
}

async function unionFor(minutes: MapMeasureArea['minutes'], assets: MapMeasureAssetAreas[]) {
	const areas = assets.flatMap((asset) =>
		asset.status === 'ok' ? asset.areas.filter((area) => area.minutes === minutes) : [],
	)
	const polygons = areas.flatMap((area) => (area.status === 'ok' ? [area.polygon] : []))
	const complete = areas.every((area) => area.status !== 'pending')
	return { minutes, geometry: await unionOfAreas(polygons), complete }
}

export async function measureAccessAreas(
	input: MapMeasureAccessAreasInput,
	waitMs = ACCESS_AREA_WAIT_MS,
): Promise<MapMeasureAccessAreasResult> {
	const placed = await loadPlacedAssets(input.operationId, input.assetIds)
	const avoid = await loadAvoid(input.operationId, new Set())
	const asked = placed.map((asset) => {
		const orsProfile = toOrsProfile(asset.profile)
		const tickets = orsProfile
			? input.minutes.map((minutes) => {
					const area = { ...asset, orsProfile, minutes, avoid }
					const ticket = cache.request({ ...area, sameAreaMeters: sameAreaMeters(asset.profile) })
					return { minutes, ticket }
				})
			: null
		return { assetId: asset.assetId, tickets }
	})
	await settleWithin(
		asked.flatMap((asset) => asset.tickets?.map(({ ticket }) => ticket) ?? []),
		waitMs,
	)
	const assets = asked.map(({ assetId, tickets }): MapMeasureAssetAreas => {
		if (!tickets) return { assetId, status: 'no_profile' }
		const areas = tickets.map(({ minutes, ticket }) => areaOf(minutes, ticket))
		return { assetId, status: 'ok', areas }
	})
	const unions = await Promise.all(input.minutes.map((minutes) => unionFor(minutes, assets)))
	return { assets, unions }
}
