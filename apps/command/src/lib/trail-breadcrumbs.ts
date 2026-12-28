export interface HistoryPointInput {
	lat: number
	lon: number
	computedAt: string | Date
}

export interface TrailBreadcrumbsResult {
	lineGeoJSON: {
		type: 'FeatureCollection'
		features: Array<{
			type: 'Feature'
			geometry: { type: 'LineString'; coordinates: Array<[number, number]> }
			properties: Record<string, unknown>
		}>
	}
}

// The oldest point of a trail fades to this opacity, the newest sits at 0.9 (the trail
// layer's old constant value, kept as the "fully visible" end of the fade).
const OLDEST_TRAIL_OPACITY = 0.15
const NEWEST_TRAIL_OPACITY = 0.9

// Builds a Moyen's raw history into a fading line — one small LineString feature per
// consecutive pair of points, each carrying its own `opacity` (oldest = most
// transparent, newest = most opaque). Deliberately NOT a single feature with MapLibre's
// `line-gradient` paint: that requires swapping the layer's paint *type* in and out
// (gradient vs. plain color) depending on how many Moyens are trailed at once, which is
// exactly what made the trails flicker. A per-feature `opacity`
// property keeps the layer's paint object shape constant no matter how many features or
// segments it holds, only the data changes. No per-step dots/tooltips either (dropped:
// the "étapes" markers were confusing on a busy map and their hover popups interacted
// poorly with the trail's own hover/select gating).
export function buildTrailBreadcrumbs(
	history: ReadonlyArray<HistoryPointInput>,
): TrailBreadcrumbsResult {
	if (history.length < 2) {
		return { lineGeoJSON: { type: 'FeatureCollection', features: [] } }
	}

	const edgeCount = history.length - 1
	const features: TrailBreadcrumbsResult['lineGeoJSON']['features'] = []
	for (let i = 0; i < edgeCount; i++) {
		const from = history[i]
		const to = history[i + 1]
		if (!from || !to) continue
		// 0 on the oldest edge, 1 on the newest — a single edge (edgeCount === 1) has
		// nothing to fade between, so it's rendered fully opaque.
		const recency = edgeCount === 1 ? 1 : i / (edgeCount - 1)
		const opacity = OLDEST_TRAIL_OPACITY + recency * (NEWEST_TRAIL_OPACITY - OLDEST_TRAIL_OPACITY)
		features.push({
			type: 'Feature',
			geometry: {
				type: 'LineString',
				coordinates: [
					[from.lon, from.lat],
					[to.lon, to.lat],
				],
			},
			properties: { opacity },
		})
	}

	return { lineGeoJSON: { type: 'FeatureCollection', features } }
}

export function buildMultiAssetTrailBreadcrumbs(
	history: ReadonlyArray<HistoryPointInput & { assetId?: string }>,
	assetColorsMap?: ReadonlyMap<string, string>,
): TrailBreadcrumbsResult {
	const byAsset = new Map<string, Array<HistoryPointInput & { assetId?: string }>>()
	for (const point of history) {
		const id = point.assetId ?? 'default'
		let list = byAsset.get(id)
		if (!list) {
			list = []
			byAsset.set(id, list)
		}
		list.push(point)
	}

	const allLineFeatures: TrailBreadcrumbsResult['lineGeoJSON']['features'] = []

	for (const [assetId, points] of byAsset.entries()) {
		const res = buildTrailBreadcrumbs(points)
		const color = assetColorsMap?.get(assetId) ?? '#f97316'
		for (const lineFeature of res.lineGeoJSON.features) {
			allLineFeatures.push({
				...lineFeature,
				properties: {
					...lineFeature.properties,
					assetId: assetId === 'default' ? undefined : assetId,
					color,
				},
			})
		}
	}

	return {
		lineGeoJSON: {
			type: 'FeatureCollection',
			features: allLineFeatures,
		},
	}
}
