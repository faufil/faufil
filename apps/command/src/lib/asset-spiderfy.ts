// DOM-marker "spiderfy" geometry for the Operation map: co-located markers
// are fanned out around their anchor so each stays visible, hoverable and clickable.
// MapLibre has no native spiderfy for DOM `<Marker>`s, so grouping and offsets are pure
// functions here. Ids are opaque (decision 1): the caller prefixes them by kind.

export interface SpiderfyScreenPoint {
	id: string
	/** Projected screen-space pixel position (from `map.project([lon, lat])`). */
	x: number
	y: number
	/** Extra room this marker needs past the threshold (its map badges). */
	padPx?: number
}

// A group of markers that collide on screen. `anchor` is the centroid pixel of the
// members; `ids` keeps input order and has length ≥ 1 (a length-1 group is a lone marker,
// rendered normally with no fan-out).
export interface MarkerCluster {
	ids: string[]
	anchor: { x: number; y: number }
	/** Ring spacing for this pile: the threshold plus twice its widest member's pad. */
	separationPx: number
}

// Group markers whose projected screen positions collide — mutually within `thresholdPx`
// (plus each one's own `padPx`) via *transitive* proximity, so a chain of
// near-neighbours reads as one pile. O(n²) union-find, recomputed on zoom-settle / position
// updates only. Deterministic: clusters and their ids follow first-seen input order.
export function groupCollidingMarkers(
	points: readonly SpiderfyScreenPoint[],
	thresholdPx: number,
): MarkerCluster[] {
	const n = points.length
	const parent = points.map((_, i) => i)
	const find = (start: number): number => {
		let root = start
		while (parent[root] !== root) root = parent[root]
		// Path-compress so repeated finds stay near-flat.
		let node = start
		while (parent[node] !== root) {
			const next = parent[node]
			parent[node] = root
			node = next
		}
		return root
	}
	const union = (a: number, b: number) => {
		const ra = find(a)
		const rb = find(b)
		if (ra !== rb) parent[ra] = rb
	}

	for (let i = 0; i < n; i++) {
		for (let j = i + 1; j < n; j++) {
			const dx = points[i].x - points[j].x
			const dy = points[i].y - points[j].y
			const reach = thresholdPx + (points[i].padPx ?? 0) + (points[j].padPx ?? 0)
			if (dx * dx + dy * dy < reach * reach) union(i, j)
		}
	}

	const order: number[] = []
	const byRoot = new Map<number, number[]>()
	for (let i = 0; i < n; i++) {
		const root = find(i)
		let bucket = byRoot.get(root)
		if (!bucket) {
			bucket = []
			byRoot.set(root, bucket)
			order.push(root)
		}
		bucket.push(i)
	}

	return order.map((root) => {
		const idxs = byRoot.get(root) ?? []
		let sx = 0
		let sy = 0
		let maxPad = 0
		for (const k of idxs) {
			sx += points[k].x
			sy += points[k].y
			maxPad = Math.max(maxPad, points[k].padPx ?? 0)
		}
		return {
			ids: idxs.map((k) => points[k].id),
			anchor: { x: sx / idxs.length, y: sy / idxs.length },
			separationPx: thresholdPx + 2 * maxPad,
		}
	})
}

export interface SpiderfyOffset {
	/** Pixel offset from the cluster anchor (fed to react-map-gl `<Marker offset>`). */
	dx: number
	dy: number
	/** The leg's angle in radians, for drawing a leader line back to the anchor. */
	angle: number
}

// Above this many members, a cluster no longer fans out at all: the caller
// renders a single numbered point at the anchor instead of calling
// `computeSpiderfyOffsets` (see map-entity-layers.tsx / use-marker-layout.ts). This is
// the same threshold that once switched the ring to a spiral. The spiral is gone but the
// number stays, so it becomes the upper bound of this function's domain
// rather than an internal branch of it.
export const SPIDERFY_CIRCLE_MAX = 8

// Pixel offsets from the anchor for `count` fanned markers, evenly spaced on a ring
// (first leg pointing straight up). Convention mirrors Leaflet.markercluster's spiderfy.
// Returns [] for count ≤ 0. Callers never invoke this above `SPIDERFY_CIRCLE_MAX` — a
// pile that size renders as a single counted point instead.
//
// `separationPx` is the same collision threshold the caller passed
// to `groupCollidingMarkers` (MARKER_COLLISION_PX in operation-map.tsx: one value drives
// both when two markers are considered piled *and* how far apart the permanent fan-out
// holds them — they can no longer drift apart like the old fixed 30-vs-50px split did).
// The ring radius is the smallest one that keeps `count` evenly-spaced neighbours from
// touching: R = separationPx / (2·sin(π/n)), for n ≥ 2. A singleton (n = 1, division by
// zero in that formula) is never offset — exact position, matching the caller, which
// never even fans out a length-1 cluster.
export function computeSpiderfyOffsets(count: number, separationPx: number): SpiderfyOffset[] {
	if (count <= 0) return []
	const start = -Math.PI / 2 // first leg points up

	if (count === 1) return [{ dx: 0, dy: 0, angle: start }]

	const circleRadius = separationPx / (2 * Math.sin(Math.PI / count))
	const step = (2 * Math.PI) / count
	const offsets: SpiderfyOffset[] = []
	for (let i = 0; i < count; i++) {
		const angle = start + i * step
		offsets.push({
			dx: circleRadius * Math.cos(angle),
			dy: circleRadius * Math.sin(angle),
			angle,
		})
	}
	return offsets
}

// A stable identity for a cluster, independent of input/render order, so the "which group
// is currently fanned out" state survives live position updates and re-projections as long
// as the same moyens are still piled together. Sorted member ids joined.
export function clusterKey(ids: readonly string[]): string {
	return [...ids].sort().join('|')
}
