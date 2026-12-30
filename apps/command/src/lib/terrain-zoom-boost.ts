// Seen from afar, real heights look flat: ×1 and ×3 give the same map of a whole country.
// So the chosen exaggeration is multiplied by a boost of 12 at zoom 6 and below, easing
// down to 1 at zoom 11 and beyond. The boost shrinks by the same ratio per zoom level, as
// the scale does, so a continuous zoom never sees the relief jump.
const BOOST_MAX = 12
const BOOST_FROM_ZOOM = 6
const BOOST_UNTIL_ZOOM = 11

export function terrainZoomBoost(zoom: number): number {
	const clamped = Math.min(Math.max(zoom, BOOST_FROM_ZOOM), BOOST_UNTIL_ZOOM)
	const left = (BOOST_UNTIL_ZOOM - clamped) / (BOOST_UNTIL_ZOOM - BOOST_FROM_ZOOM)
	return BOOST_MAX ** left
}
