// The pure state ↔ list translation behind the POI panel's single
// filtered/prioritized list: filtering (search/type/segment/dangerous/raised zones),
// then partitioning by the map's own viewport into "dans la vue" / "ailleurs sur la
// carte". Kept out of the JSX (same "extract the logic, test that" convention as
// journal-filter.ts / map-search-filter.ts) so the partition/sort rules — especially
// the two easy-to-get-wrong ones, a Zone whose bbox engulfs the view and a POI with no
// coordinates — are unit-testable without rendering a map.
import { type ZoneGeometry, haversineDistanceMeters } from '@faufil/domain'

import type { PoiRow } from './dialogs'
import type { ZoneRow } from './zone-dialogs'

export type PoiPanelSegment = 'all' | 'points' | 'zones'

export interface PoiPanelFilterState {
	query: string
	// A poiTypeId or zoneTypeId, mixed in one axis — `null` = "Tout type".
	typeId: string | null
	segment: PoiPanelSegment
	dangerousOnly: boolean
	// Default `false` — the one filter whose default isn't neutral:
	// a levée Zone is hidden until this is checked.
	showRaisedZones: boolean
	limitToView: boolean
}

export const EMPTY_POI_PANEL_FILTER: PoiPanelFilterState = {
	query: '',
	typeId: null,
	segment: 'all',
	dangerousOnly: false,
	showRaisedZones: false,
	limitToView: false,
}

// Whether "Réinitialiser" should show — includes `showRaisedZones` even though
// checking it *widens* the list, because it is still a departure from the default.
export function isPoiPanelFilterActive(state: PoiPanelFilterState): boolean {
	return (
		state.query.trim() !== '' ||
		state.typeId !== null ||
		state.segment !== 'all' ||
		state.dangerousOnly ||
		state.showRaisedZones ||
		state.limitToView
	)
}

export interface MapBounds {
	north: number
	south: number
	east: number
	west: number
}

export interface GeoPoint {
	lat: number
	lon: number
}

export type PoiPanelItem =
	| { kind: 'poi'; poi: PoiRow; distanceMeters: number | null; inView: boolean }
	| { kind: 'zone'; zone: ZoneRow; distanceMeters: number | null; inView: boolean }

export interface PoiPanelGroups {
	inView: PoiPanelItem[]
	elsewhere: PoiPanelItem[]
}

export interface PoiPanelFilterResult {
	// N — every POI + every Zone, raised included, filters and bounds both ignored.
	totalCount: number
	// n — every item surviving the filters (and, when `limitToView` is on, the
	// viewport too). Equal to `items.length`.
	matchedCount: number
	// Every matching item, alphabetically sorted (fr `localeCompare`) — rendered
	// directly, ungrouped, when `groups` is null.
	items: PoiPanelItem[]
	// null exactly when `mapBounds` was null (the map has never reported a viewport,
	// e.g. the POI tab opened by direct URL before the map mounted) — the caller then
	// renders `items` as one headerless group with no distance.
	groups: PoiPanelGroups | null
}

export interface FilterPoiPanelInput {
	pois: PoiRow[]
	zones: ZoneRow[]
	filter: PoiPanelFilterState
	mapBounds: MapBounds | null
	// The map's current viewport center — distances are measured from here, not from
	// the bounds' own midpoint, so a "Localiser" flyTo and a filter-computed distance
	// never disagree about what "the view" means.
	viewCenter: GeoPoint | null
}

// Case- and accent-insensitive: "café" matches "cafe" and vice versa.
// No existing helper for this in the codebase (map-search-filter.ts's own search is
// case-only) — NFD-decompose, then strip every combining mark (Unicode `\p{M}`
// property escape, not a hand-rolled codepoint range — the modern idiom for this
// exact "strip accents" recipe).
function normalizeForSearch(value: string): string {
	return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function matchesQuery(name: string, query: string): boolean {
	const needle = normalizeForSearch(query.trim())
	if (needle.length === 0) return true
	return normalizeForSearch(name).includes(needle)
}

// Average of the outer ring's vertices (dropping the closing duplicate) — an
// approximation, same spirit as this codebase's other planar geo helpers
// (packages/domain/src/geo.ts), exact enough at Operation scale.
function zoneCentroid(geometry: ZoneGeometry): GeoPoint {
	const ring = geometry.coordinates[0] ?? []
	const points = ring.slice(0, -1)
	if (points.length === 0) return { lat: 0, lon: 0 }
	let latSum = 0
	let lonSum = 0
	for (const [lon, lat] of points) {
		latSum += lat
		lonSum += lon
	}
	return { lat: latSum / points.length, lon: lonSum / points.length }
}

export interface BoundingBox {
	minLat: number
	maxLat: number
	minLon: number
	maxLon: number
}

// Exported for operation-map.tsx's own "Localiser" a Zone (fitBounds on this same
// bbox) — the panel's in-view partition and the map's own fly-to must agree on what
// a Zone's box is, so this is the one place it's computed.
export function zoneBoundingBox(geometry: ZoneGeometry): BoundingBox {
	const ring = geometry.coordinates[0] ?? []
	let minLat = ring[0]?.[1] ?? 0
	let maxLat = minLat
	let minLon = ring[0]?.[0] ?? 0
	let maxLon = minLon
	for (const [lon, lat] of ring) {
		minLat = Math.min(minLat, lat)
		maxLat = Math.max(maxLat, lat)
		minLon = Math.min(minLon, lon)
		maxLon = Math.max(maxLon, lon)
	}
	return { minLat, maxLat, minLon, maxLon }
}

// Bounding box of a set of points, in map coordinates, for "a click on a
// group-as-point zooms to the group's extent" (map-entity-layers.tsx), same shape and
// convention as `zoneBoundingBox` above, so both feed the same `fitBounds` call site
// (operation-map.tsx) without a second bbox type to keep in sync.
export function groupBoundingBox(points: readonly { lat: number; lon: number }[]): BoundingBox {
	let minLat = points[0].lat
	let maxLat = minLat
	let minLon = points[0].lon
	let maxLon = minLon
	for (const point of points) {
		minLat = Math.min(minLat, point.lat)
		maxLat = Math.max(maxLat, point.lat)
		minLon = Math.min(minLon, point.lon)
		maxLon = Math.max(maxLon, point.lon)
	}
	return { minLat, maxLat, minLon, maxLon }
}

function isPointInBounds(point: GeoPoint, bounds: MapBounds): boolean {
	return (
		point.lat <= bounds.north &&
		point.lat >= bounds.south &&
		point.lon >= bounds.west &&
		point.lon <= bounds.east
	)
}

// A rectangle-overlap test, not "does any vertex fall inside the bounds" — a Zone
// whose polygon engulfs the whole viewport (no vertex inside it) must still count as
// "dans la vue".
function zoneBoundsIntersect(geometry: ZoneGeometry, bounds: MapBounds): boolean {
	const bbox = zoneBoundingBox(geometry)
	return (
		bbox.minLat <= bounds.north &&
		bbox.maxLat >= bounds.south &&
		bbox.minLon <= bounds.east &&
		bbox.maxLon >= bounds.west
	)
}

function itemName(item: PoiPanelItem): string {
	return item.kind === 'poi' ? item.poi.name : item.zone.name
}

function itemTypeId(item: PoiPanelItem): string {
	return item.kind === 'poi' ? item.poi.poiTypeId : item.zone.zoneTypeId
}

export function filterPoiPanel({
	pois,
	zones,
	filter,
	mapBounds,
	viewCenter,
}: FilterPoiPanelInput): PoiPanelFilterResult {
	const totalCount = pois.length + zones.length

	// Distance is gated on `mapBounds` as well as `viewCenter`: the URL can carry a
	// `lat`/`lon` before the map has ever mounted/reported (a shared link opened
	// straight to the POI tab), and that "camera unknown" window must
	// render with no distance at all, not a distance computed against a coordinate the
	// panel has no other evidence the camera actually reflects.
	const showDistance = mapBounds !== null && viewCenter !== null
	let items: PoiPanelItem[] = [
		...pois.map(
			(poi): PoiPanelItem => ({
				kind: 'poi',
				poi,
				distanceMeters:
					showDistance && poi.lat != null && poi.lon != null
						? haversineDistanceMeters(viewCenter, { lat: poi.lat, lon: poi.lon })
						: null,
				inView:
					mapBounds !== null &&
					poi.lat != null &&
					poi.lon != null &&
					isPointInBounds({ lat: poi.lat, lon: poi.lon }, mapBounds),
			}),
		),
		...zones.map((zone): PoiPanelItem => {
			const center = zoneCentroid(zone.geometry)
			return {
				kind: 'zone',
				zone,
				distanceMeters: showDistance ? haversineDistanceMeters(viewCenter, center) : null,
				inView: mapBounds !== null && zoneBoundsIntersect(zone.geometry, mapBounds),
			}
		}),
	]

	// Default filter, not neutral — a levée Zone is hidden unless asked for.
	if (!filter.showRaisedZones) {
		items = items.filter((item) => item.kind !== 'zone' || item.zone.status !== 'levé')
	}
	if (filter.segment === 'points') items = items.filter((item) => item.kind === 'poi')
	if (filter.segment === 'zones') items = items.filter((item) => item.kind === 'zone')
	if (filter.typeId) items = items.filter((item) => itemTypeId(item) === filter.typeId)
	// A Zone carries no `dangerous` (its `kind` carries that axis) — checked,
	// this filter lets no Zone through at all. Deliberate.
	if (filter.dangerousOnly)
		items = items.filter((item) => item.kind === 'poi' && item.poi.dangerous)
	if (filter.query.trim())
		items = items.filter((item) => matchesQuery(itemName(item), filter.query))

	items.sort((a, b) => itemName(a).localeCompare(itemName(b), 'fr'))

	if (mapBounds === null) {
		return { totalCount, matchedCount: items.length, items, groups: null }
	}

	const inView = items.filter((item) => item.inView)
	const elsewhere = filter.limitToView ? [] : items.filter((item) => !item.inView)
	const matchedCount = inView.length + elsewhere.length

	return { totalCount, matchedCount, items, groups: { inView, elsewhere } }
}
