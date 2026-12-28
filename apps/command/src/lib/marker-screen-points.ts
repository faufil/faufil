// Screen position of every marker as map-entity-layers.tsx draws it: a lone marker at its
// own point, a pile's member at the centroid shifted by its ring offset. A pile past
// SPIDERFY_CIRCLE_MAX is one counted point with no name, so it yields nothing.
// use-marker-layout.ts places the 2D names and the 3D panels from these points.

import { type MarkerCluster, SPIDERFY_CIRCLE_MAX, computeSpiderfyOffsets } from './asset-spiderfy'
import {
	type LonLat,
	type LonLatOf,
	type MarkerRef,
	resolveClusterMembers,
} from './marker-location'

export type MarkerScreenPoint = { ref: MarkerRef; x: number; y: number }

export function markerScreenPoints(
	clusters: readonly MarkerCluster[],
	lonLatOf: LonLatOf,
	project: (lonLat: LonLat) => { x: number; y: number },
): MarkerScreenPoint[] {
	return clusters.flatMap((cluster) => {
		if (cluster.ids.length > SPIDERFY_CIRCLE_MAX) return []
		const { resolved, anchor } = resolveClusterMembers(cluster, lonLatOf)
		if (!anchor) return []
		const centre = project(anchor)
		const offsets = computeSpiderfyOffsets(resolved.length, cluster.separationPx)
		return resolved.map(({ ref }, index) => ({
			ref,
			x: centre.x + offsets[index].dx,
			y: centre.y + offsets[index].dy,
		}))
	})
}
