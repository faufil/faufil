// Where a marker is actually drawn once piles are fanned out or counted. One
// source for the render loop (map-entity-layers.tsx) and for anything that must point at
// a marker from outside it, such as the message bubble: both agree on the
// pile's centroid and on each member's ring offset. Pure, no map or React.

import { type MarkerCluster, SPIDERFY_CIRCLE_MAX, computeSpiderfyOffsets } from './asset-spiderfy'
import { type MarkerRefKind, markerRefKey, parseMarkerRefKey } from './marker-ref-key'

export type LonLat = { lon: number; lat: number }
export type MarkerRef = { kind: MarkerRefKind; id: string }
export type LonLatOf = (ref: MarkerRef) => LonLat | undefined

// A Moyen by its asset id, a POI by its id: the two kinds a pile mixes.
export function lonLatLookup(
	markerById: ReadonlyMap<string, LonLat>,
	poiPositionById: ReadonlyMap<string, LonLat>,
): LonLatOf {
	return (ref) => (ref.kind === 'asset' ? markerById.get(ref.id) : poiPositionById.get(ref.id))
}

// A pile's members that still resolve to a coordinate, and the centroid they fan out from.
export function resolveClusterMembers(
	cluster: Pick<MarkerCluster, 'ids'>,
	lonLatOf: LonLatOf,
): { resolved: (LonLat & { ref: MarkerRef })[]; anchor: LonLat | null } {
	const resolved: (LonLat & { ref: MarkerRef })[] = []
	for (const ref of cluster.ids.map(parseMarkerRefKey)) {
		const lonLat = lonLatOf(ref)
		if (lonLat) resolved.push({ ref, lat: lonLat.lat, lon: lonLat.lon })
	}
	if (resolved.length === 0) return { resolved, anchor: null }
	const anchor = {
		lat: resolved.reduce((sum, entry) => sum + entry.lat, 0) / resolved.length,
		lon: resolved.reduce((sum, entry) => sum + entry.lon, 0) / resolved.length,
	}
	return { resolved, anchor }
}

// `grouped`: the marker is inside a counted point, drawn at the pile's centroid.
export interface MarkerLocation extends LonLat {
	offset: [number, number]
	grouped: boolean
}

export function locateMarker(
	clusters: readonly MarkerCluster[],
	key: string,
	lonLatOf: LonLatOf,
): MarkerLocation | null {
	const cluster = clusters.find((candidate) => candidate.ids.includes(key))
	if (!cluster) return null
	if (cluster.ids.length === 1) {
		const lonLat = lonLatOf(parseMarkerRefKey(key))
		return lonLat ? { ...lonLat, offset: [0, 0], grouped: false } : null
	}
	const { resolved, anchor } = resolveClusterMembers(cluster, lonLatOf)
	const index = resolved.findIndex((entry) => markerRefKey(entry.ref.kind, entry.ref.id) === key)
	if (!anchor || index === -1) return null
	if (cluster.ids.length > SPIDERFY_CIRCLE_MAX) return { ...anchor, offset: [0, 0], grouped: true }
	const offset = computeSpiderfyOffsets(resolved.length, cluster.separationPx)[index]
	return { ...anchor, offset: [offset.dx, offset.dy], grouped: false }
}
