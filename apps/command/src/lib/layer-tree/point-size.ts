import { type SizeRule, pointRadius } from '@faufil/domain'
import type { ExpressionSpecification, MapGeoJSONFeature, Map as MapLibreMap } from 'maplibre-gl'

// « Taille des points » on the map. A sized point is a
// disc whose radius pointRadius gives; the large ones are drawn under the small
// ones so none disappears, and a click reaches the smallest point under it.

// A fixed point: the 10 px square of an Objet, the 5 px circle of a Calque lié.
export const FIXED_POINT_RADIUS = 5
// A small point is still easy to click: its clickable area is at least this.
export const MIN_HIT_RADIUS = 10
// The white edge around a point counts as part of it.
const EDGE = 2

// The radius of a Calque lié's points, picked per object by MapLibre the way
// pointRadius picks it for Objets de calque.
export function sizeExpression(rule: SizeRule): ExpressionSpecification | number {
	if (rule.mode === 'fixed') return FIXED_POINT_RADIUS
	if (rule.max <= 0) return rule.minRadius
	const value: ExpressionSpecification = ['get', rule.attribute]
	const scaled: ExpressionSpecification = [
		'*',
		rule.maxRadius,
		['sqrt', ['/', ['max', value, 0], rule.max]],
	]
	const clamped: ExpressionSpecification = ['max', rule.minRadius, ['min', rule.maxRadius, scaled]]
	return ['case', ['==', ['typeof', value], 'number'], clamped, rule.minRadius]
}

// Under a point of radius 5 (the square, the fixed circle), a 12 px label starts
// 0.8 em below its center; past a larger disc's edge by as much.
const LABEL_EM = 12
const LABEL_GAP = LABEL_EM * 0.8 - FIXED_POINT_RADIUS

// The label offset under a point, in em, for a radius or a per-object expression.
export function pointLabelOffset(
	radius: ExpressionSpecification | number,
): ExpressionSpecification {
	const em = (value: number) => [0, (value + LABEL_GAP) / LABEL_EM]
	if (typeof radius === 'number') return ['literal', em(radius)]
	return ['interpolate', ['linear'], radius, 0, ['literal', em(0)], 100, ['literal', em(100)]]
}

// MapLibre draws a higher sort key on top: the larger the point, the lower.
export function sizeSortKey(radius: ExpressionSpecification | number) {
	return typeof radius === 'number' ? 0 : (['-', 0, radius] as ExpressionSpecification)
}

// The radius of a Calque lié object clicked, from its tile properties.
export function linkedPointRadius(rule: SizeRule, properties: Record<string, unknown>): number {
	if (rule.mode === 'fixed') return FIXED_POINT_RADIUS
	const value = properties[rule.attribute]
	return pointRadius(rule, typeof value === 'number' ? value : null)
}

interface ScreenPoint {
	x: number
	y: number
}

// The box queried around a click, wide enough for the smallest point's area.
function hitBox(click: ScreenPoint): [[number, number], [number, number]] {
	return [
		[click.x - MIN_HIT_RADIUS, click.y - MIN_HIT_RADIUS],
		[click.x + MIN_HIT_RADIUS, click.y + MIN_HIT_RADIUS],
	]
}

interface Hit {
	geometry: { type: string; coordinates?: unknown }
}

// What a click reaches: among the points whose disc (or minimum area) covers
// the click, the smallest, then the nearest; else the first line or polygon
// right under the click (`underClick`, MapLibre's own hit test).
export function pickHit<H extends Hit>(args: {
	click: ScreenPoint
	nearClick: H[]
	underClick: H[]
	project: (lngLat: [number, number]) => ScreenPoint
	radiusOf: (hit: H) => number
}): H | undefined {
	const { click, nearClick, underClick, project, radiusOf } = args
	const reached = nearClick.flatMap((hit) => {
		if (hit.geometry.type !== 'Point') return []
		const at = project(hit.geometry.coordinates as [number, number])
		const distance = Math.hypot(at.x - click.x, at.y - click.y)
		const radius = radiusOf(hit)
		return distance <= Math.max(radius + EDGE, MIN_HIT_RADIUS) ? [{ hit, radius, distance }] : []
	})
	reached.sort((a, b) => a.radius - b.radius || a.distance - b.distance)
	return reached[0]?.hit ?? underClick.find((hit) => hit.geometry.type !== 'Point')
}

// The feature of `layers` a click on the map reaches, by pickHit.
export function clickedFeature(
	map: MapLibreMap,
	click: ScreenPoint,
	layers: string[],
	radiusOf: (feature: MapGeoJSONFeature) => number,
): MapGeoJSONFeature | undefined {
	return pickHit({
		click,
		nearClick: map.queryRenderedFeatures(hitBox(click), { layers }),
		underClick: map.queryRenderedFeatures([click.x, click.y], { layers }),
		project: (lngLat) => map.project(lngLat),
		radiusOf,
	})
}
