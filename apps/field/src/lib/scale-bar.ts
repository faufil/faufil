import { formatDistanceMeters } from './geo'

// MapLibre lays the 40,075km equator on 512px at zoom 0 (not the
// 256px of Leaflet, which drew "1 km" over ~500 m), halving every zoom level.
// A raster source's `tileSize: 256` only affects how its images are fetched.
const EQUATOR_CIRCUMFERENCE_METERS = 40_075_016.686
const WORLD_SIZE_AT_ZOOM_0_PX = 512

// "Nice" round multipliers within one order of magnitude (1m/2m/5m,
// 10m/20m/50m, ...) — same rounding approach as Leaflet's own
// L.Control.Scale, so the label reads "500 m" rather than an exact-but-ugly
// "487 m" for whatever the map's current zoom happens to cover.
const NICE_FRACTIONS = [1, 2, 5]

export interface ScaleBarInfo {
	widthPx: number
	label: string
}

// Meters-per-pixel at a given zoom/latitude. The latitude is needed
// because Mercator stretches east-west ground distance the closer to the
// poles — the same zoom level and the same screen-space pixel represent
// fewer real-world meters at high latitude than at the equator. Exported
// — used to turn a ground distance into an approximate pixel distance
// (originally for the now-retired `label-declutter.ts`, superseded by
// native symbol collision) — kept exported/reusable here
// rather than folded back to a private helper.
export function metersPerPixel(zoom: number, latitudeDeg: number): number {
	const latRad = (latitudeDeg * Math.PI) / 180
	return (EQUATOR_CIRCUMFERENCE_METERS * Math.cos(latRad)) / (WORLD_SIZE_AT_ZOOM_0_PX * 2 ** zoom)
}

// Picks the largest "nice" ground distance that still fits within `maxWidthPx`,
// then returns the bar's pixel width for it plus a label formatted like every
// other distance (`formatDistanceMeters`, in `language`). Returns
// null when the inputs can't produce a meaningful scale (non-finite zoom/
// latitude, or a latitude at/beyond the poles where Mercator scale
// degenerates to zero) — callers should render nothing rather than a bogus
// "0 m" bar in that case, same convention as MapScreen's own
// `!lastReading` guard for the locating overlay.
export function computeScaleBar(
	zoom: number,
	latitudeDeg: number,
	maxWidthPx: number,
	language: string,
): ScaleBarInfo | null {
	if (!Number.isFinite(zoom) || !Number.isFinite(latitudeDeg) || !Number.isFinite(maxWidthPx)) {
		return null
	}
	// Latitude's domain is [-90, 90] — at or beyond the poles Mercator scale
	// is undefined (cos(±90°) is only *approximately* zero in floating point,
	// not exactly, so this can't be caught by a `mpp <= 0` check below; it
	// would instead silently produce a near-meaningless microscopic scale).
	if (Math.abs(latitudeDeg) >= 90) return null

	const mpp = metersPerPixel(zoom, latitudeDeg)
	if (!Number.isFinite(mpp) || mpp <= 0) return null

	const maxMeters = maxWidthPx * mpp
	if (maxMeters <= 0) return null

	const exponent = Math.floor(Math.log10(maxMeters))
	const base = 10 ** exponent
	let niceMeters = base
	for (const fraction of NICE_FRACTIONS) {
		const candidate = fraction * base
		if (candidate <= maxMeters) niceMeters = candidate
	}

	return { widthPx: niceMeters / mpp, label: formatDistanceMeters(niceMeters, language) }
}
