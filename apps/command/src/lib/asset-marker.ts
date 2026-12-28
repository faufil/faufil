// `assetPositions.speed` is stored in m/s, same source convention
// as `trail-breadcrumbs.ts`'s own m/s→km/h factor (×3.6); rounded to a whole number
// here (unlike the trail dot's one-decimal display) per the ticket's "km/h, rounded"
// wording. Returns null unchanged so callers never render a misleading "0 km/h" for a
// reading that was never captured.
export function formatSpeedKmh(speedMps: number | null): number | null {
	if (speedMps == null) return null
	return Math.round(speedMps * 3.6)
}

// The Moyen block's third-line speed. A stationary Moyen (rounded 0 km/h) reads
// « Immobile », which says the same thing faster than « 0 km/h »; a moving one keeps
// « N km/h ». A null speed (never captured) shows nothing, exactly as before. `t` is
// passed in so this stays a pure, React-free helper testable without a render.
export function speedLabel(
	t: (key: string, options?: Record<string, unknown>) => string,
	speedKmh: number | null,
): string | null {
	if (speedKmh == null) return null
	if (speedKmh === 0) return t('workspace.equipes.assetStationary')
	return t('workspace.equipes.assetSpeed', { speed: speedKmh })
}

// Replaces `getMarkerIconStyle`: the truck-lying-down bug came from
// rotating the *pictogram itself*. The fix rotates the marker's outer shape instead
// (decision 2) and leaves the pictogram upright at every heading, so this type no
// longer carries a pictogram transform at all.
// Renommé `triangle` -> `teardrop` : la forme est désormais la pastille ronde
// prolongée d'un nez arrondi (le triangle plein se lisait trop lourd sur la carte),
// pas un triangle isocèle. Le comportement, lui, est inchangé.
export type AssetMarkerShape = 'teardrop' | 'circle'

// A discriminated union, not a `{ shape, rotation: number | null }` pair — `circle`
// always pairs with "no rotation to show" and `teardrop` always carries one (normalized
// to (-180, 180] via `normalizeAngle` below); the compiler should reject the
// `{ shape: 'circle', rotation: 45 }` that a plain nullable field would let through
// silently.
export type AssetMarkerOrientation =
	| { shape: 'circle'; rotation: null }
	| { shape: 'teardrop'; rotation: number }

// heading == null (no cap yet, or a manually-placed position, decision 3) -> the
// existing round marker, unchanged, asserting no direction it doesn't have.
// Otherwise -> the oriented teardrop (decision 1), rotated screen-relative to the map's own
// camera bearing (decision 4) — same `cap - bearing` convention App Terrain's
// `computeSelfMarkerRotation` already uses; the App PC marker is
// a DOM `<Marker>` rather than a GL symbol layer, so the subtraction has to be done
// here instead of being handled by `icon-rotation-alignment`.
export function assetMarkerOrientation(
	heading: number | null,
	cameraBearingDeg: number,
): AssetMarkerOrientation {
	if (heading == null) return { shape: 'circle', rotation: null }
	return { shape: 'teardrop', rotation: normalizeAngle(heading - cameraBearingDeg) }
}

// Wraps a raw angle difference into (-180, 180] — the shortest signed rotation that
// lands on the same visual orientation. The shape's CSS `transform: rotate()` carries a
// transition (a live Moyen's cap updates continuously; snapping it every reading reads
// worse than the near-static circle it replaces), so an un-normalized value matters: a
// Moyen whose cap crosses due north (350deg -> 10deg) would otherwise compute nearby raw
// deltas on opposite sides of the wrap (350 and 10, 340deg apart) and visibly spin
// most of the way round instead of turning the 20deg it actually did. Normalizing each
// side independently keeps both close to 0 (350 -> -10, 10 -> 10), so the transition
// takes the short way.
export function normalizeAngle(angleDeg: number): number {
	const wrapped = ((angleDeg % 360) + 360) % 360
	return wrapped > 180 ? wrapped - 360 : wrapped
}
