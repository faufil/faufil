import { type IconName, getPresenceTier } from '@faufil/domain'

import { buildCircleGeoJSON } from './circle-geojson'
import { ARRIVAL_PROXIMITY_METERS } from './geo'
import {
	type MarkerFeatureProperties,
	type MoyenMarkerInput,
	type PoiMarkerInput,
	buildMarkerFeatureCollection,
} from './marker-feature'
import type { PendingPoiMarkerInput } from './pending-poi'
import { pendingPoiMarkers } from './pending-poi'
import type { OutboxEntry } from './poi-outbox'
import { outboxMarkers } from './poi-outbox'
import { buildRouteTraceGeoJSON } from './route-trace'
import type { RouterOutputs } from './trpc'

// The pure "query data -> GeoJSON/derived value" glue that used to sit
// inline in MapScreen.tsx's own `useMemo` bodies. Every function here is a thin wrapper
// around an already-pure, already-tested `lib/` module (circle-geojson.ts,
// marker-feature.ts, route-trace.ts) — this file's own job is only the mapping between
// this screen's query shapes and those modules' own input shapes, not re-implementing
// what they already do. MapScreen.tsx keeps the `useMemo` wrapper itself (a React
// concern); only the function bodies moved here.

// A POI with no coordinates yet can't be drawn or framed on; every caller of
// this narrowed list (`poisWithCoords`) exists precisely so nobody re-checks `lat`/`lon`
// for null further downstream.
export function filterPoisWithCoords<T extends { lat: number | null; lon: number | null }>(
	pois: readonly T[] | undefined,
): (T & { lat: number; lon: number })[] {
	return (pois ?? []).filter(
		(poi): poi is T & { lat: number; lon: number } => poi.lat !== null && poi.lon !== null,
	)
}

// Matches App PC's own `operation-map.tsx` client-side filter: `zone.list` has no
// server-side status filter, so a raised (`levé`) zone would otherwise still render here.
export function selectActiveZones<T extends { status: string }>(
	zones: readonly T[] | undefined,
): T[] {
	return (zones ?? []).filter((zone) => zone.status === 'actif')
}

export function buildZoneTypeById<T extends { id: string }>(
	zoneTypes: readonly T[] | undefined,
): Map<string, T> {
	return new Map((zoneTypes ?? []).map((zoneType) => [zoneType.id, zoneType]))
}

type PoiAssignmentRoute = RouterOutputs['poiAssignment']['listRoutes'][number]

// Filtered client-side to the caller's own active destination in
// `buildRouteTraceGeoJSON`; this screen only ever needs the drawn geometry, not
// `distanceToRouteMeters` (that's App Terrain's own deviation-detection concern,
// server-side, see route-trace.ts's own comment).
export function selectRouteTraceGeoJSON(
	routes: PoiAssignmentRoute[] | undefined,
	myPoiAssignmentId: string | undefined,
	position: { lat: number; lon: number } | undefined,
): GeoJSON.FeatureCollection {
	return buildRouteTraceGeoJSON(routes, myPoiAssignmentId, position).geoJSON
}

// Visualizes `lastReading.accuracy` as a ground-radius circle around the self
// marker. Drawn as polygon geometry rather than pixel `circle-radius` so it stays
// accurate across zoom levels (see circle-geojson.ts).
export function buildAccuracyCircleGeoJSON(
	lastReading: { lat: number; lon: number; accuracy: number } | null,
): GeoJSON.FeatureCollection {
	return lastReading
		? buildCircleGeoJSON(lastReading, lastReading.accuracy)
		: { type: 'FeatureCollection', features: [] }
}

// The arrival-zone circle (drawn around the active destination POI) only appears
// once the asset is within this wider radius of it — showing it as soon as any
// destination is active, even kilometers away, would add visual noise for no benefit.
// Picked from the ticket's own suggested 200-300m range, not derived from any config
// value; revisit if real usage shows it's poorly calibrated.
export const ARRIVAL_ZONE_VISIBILITY_RADIUS_METERS = 250

export interface ArrivalZoneCircleInput {
	myDestination: { lat: number; lon: number; arrivedAt: unknown } | null | undefined
	hasDestinationPoiType: boolean
	distanceMeters: number | null
}

export interface ArrivalZoneCircleResult {
	show: boolean
	geoJSON: GeoJSON.FeatureCollection
}

// Gated on proximity and hidden again once arrival is already
// recorded — nothing left to trigger at that point.
export function resolveArrivalZoneCircle({
	myDestination,
	hasDestinationPoiType,
	distanceMeters,
}: ArrivalZoneCircleInput): ArrivalZoneCircleResult {
	const show = Boolean(
		myDestination &&
			hasDestinationPoiType &&
			!myDestination.arrivedAt &&
			distanceMeters !== null &&
			distanceMeters <= ARRIVAL_ZONE_VISIBILITY_RADIUS_METERS,
	)
	return {
		show,
		geoJSON:
			show && myDestination
				? buildCircleGeoJSON(myDestination, ARRIVAL_PROXIMITY_METERS)
				: { type: 'FeatureCollection', features: [] },
	}
}

export interface MapMarkerMoyenInput {
	assetId: string
	assetName: string
	lat: number
	lon: number
	icon: IconName
	color: string
	// z.date() serialises to an ISO string without a superjson transformer, but
	// `getPresenceTier` accepts either — see position.ts's own comment.
	lastCapturedAt: Date | string
}

export interface MapMarkerPoiInput {
	id: string
	name: string
	lat: number
	lon: number
	poiTypeId: string
	dangerous?: boolean
}

export interface MapMarkerPoiTypeLookup {
	icon: IconName
	color: string
}

export interface BuildMapMarkerFeatureCollectionParams {
	moyens: readonly MapMarkerMoyenInput[] | undefined
	// The caller's own assigned Moyen shares the exact GPS point of the "Soi"
	// marker, so its Moyen icon is dropped from this collection (the arrow stays the
	// sole representation of one's own position).
	selfAssignedMoyenAssetId: string | undefined
	poisWithCoords: readonly MapMarkerPoiInput[]
	poiTypeById: Map<string, MapMarkerPoiTypeLookup>
	dispatchedPoiIds: ReadonlySet<string>
	showMoyenLabels: boolean
	showPoiLabels: boolean
	pendingPois: readonly PendingPoiMarkerInput[]
	outboxEntries: readonly OutboxEntry[]
}

// The combined Moyen+POI SymbolLayer's own GeoJSON, assembled from this
// screen's several query results (Moyens, POIs, POI Types, active dispatches, the
// pending/outbox markers) — everything past this point is `buildMarkerFeatureCollection`
// itself (marker-feature.ts), already pure and already tested.
export function buildMapMarkerFeatureCollection({
	moyens,
	selfAssignedMoyenAssetId,
	poisWithCoords,
	poiTypeById,
	dispatchedPoiIds,
	showMoyenLabels,
	showPoiLabels,
	pendingPois,
	outboxEntries,
}: BuildMapMarkerFeatureCollectionParams): GeoJSON.FeatureCollection<
	GeoJSON.Point,
	MarkerFeatureProperties
> {
	const moyenInputs: MoyenMarkerInput[] = (moyens ?? [])
		.filter((moyen) => moyen.assetId !== selfAssignedMoyenAssetId)
		.map((moyen) => ({
			assetId: moyen.assetId,
			name: moyen.assetName,
			lat: moyen.lat,
			lon: moyen.lon,
			icon: moyen.icon,
			color: moyen.color,
			// Fraîcheur, derived from the Moyen's OWN business timestamp,
			// never from the query's own `dataUpdatedAt` (see MapScreen's original comment).
			stale: getPresenceTier(moyen.lastCapturedAt) === 'stale',
		}))

	const poiInputs: PoiMarkerInput[] = poisWithCoords.flatMap((poi) => {
		// Same "skip a POI whose Type has vanished from underneath it" guard the removed
		// ViewAnnotation rendering had.
		const poiType = poiTypeById.get(poi.poiTypeId)
		if (!poiType) return []
		return [
			{
				id: poi.id,
				name: poi.name,
				lat: poi.lat,
				lon: poi.lon,
				icon: poiType.icon,
				color: poiType.color,
				hasActiveAssignment: dispatchedPoiIds.has(poi.id),
				dangerous: poi.dangerous,
			},
		]
	})

	return buildMarkerFeatureCollection(
		moyenInputs,
		poiInputs,
		showMoyenLabels,
		showPoiLabels,
		// Provisional markers ride the same source and the same layers.
		pendingPoiMarkers(pendingPois),
		// Queued creations, drawn with an explicit "not synced" mark.
		outboxMarkers(outboxEntries).map((marker) => ({
			clientId: marker.clientId,
			name: marker.name,
			lat: marker.lat,
			lon: marker.lon,
			icon: marker.icon,
			color: marker.color,
			failed: marker.failed,
		})),
	)
}
