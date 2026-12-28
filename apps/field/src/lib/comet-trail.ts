// The GPS "comet": a short, fading trail of the carrier's *real* recent
// positions, drawn behind the self-marker in Navigation mode (shows the actual
// path walked/driven, including deviations from the planned route). Backed by a
// bounded ring buffer so memory never grows: points older than COMET_MAX_AGE_MS
// or beyond COMET_MAX_POINTS are dropped. Pure module (no React / no map), so the
// bounding is unit-testable without a device.

export const COMET_SOURCE_ID = 'self-comet-source'
export const COMET_LAYER_ID = 'self-comet-layer'

// Short window, bounded in both time and count ("petite" comète, ~60s /
// pas une trace complète). At a ~1 Hz fix cadence the age bound dominates; the
// count is the hard memory ceiling for a burst of denser fixes.
export const COMET_MAX_AGE_MS = 60_000
export const COMET_MAX_POINTS = 60

export interface CometPoint {
	lat: number
	lon: number
	// Epoch ms of the reading (its own `capturedAt`), used for the age bound.
	t: number
}

// Append a point, then drop everything older than the age window and cap the
// length — returns the same array reference unchanged when the point is a
// duplicate of the head, so an unchanged fix doesn't churn React state.
export function pushCometPoint(buffer: readonly CometPoint[], point: CometPoint): CometPoint[] {
	const head = buffer[buffer.length - 1]
	if (head && head.lat === point.lat && head.lon === point.lon) {
		return buffer as CometPoint[]
	}
	const withNew = [...buffer, point].filter((p) => point.t - p.t <= COMET_MAX_AGE_MS)
	return withNew.length > COMET_MAX_POINTS
		? withNew.slice(withNew.length - COMET_MAX_POINTS)
		: withNew
}

// A single LineString (oldest → newest, so `line-progress` 0 is the faded tail
// and 1 the opaque head at the marker). Fewer than two points can't form a
// line — yields an empty collection, rendering nothing.
export function buildCometFeatureCollection(
	buffer: readonly CometPoint[],
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
	if (buffer.length < 2) {
		return { type: 'FeatureCollection', features: [] }
	}
	return {
		type: 'FeatureCollection',
		features: [
			{
				type: 'Feature',
				properties: {},
				geometry: { type: 'LineString', coordinates: buffer.map((p) => [p.lon, p.lat]) },
			},
		],
	}
}

// `#rrggbb` → `rgba(r, g, b, a)` — MapLibre accepts rgba() strings, and this lets
// the comet's `line-gradient` fade the route blue's *alpha* (not lerp through a
// second hue) from a transparent tail to a near-opaque head.
export function withAlpha(hex: string, alpha: number): string {
	const h = hex.replace('#', '')
	const r = Number.parseInt(h.slice(0, 2), 16)
	const g = Number.parseInt(h.slice(2, 4), 16)
	const b = Number.parseInt(h.slice(4, 6), 16)
	return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
