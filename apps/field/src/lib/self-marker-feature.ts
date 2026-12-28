import type { LatLon } from '../hooks/useAnimatedPosition'

// Replaces the self-marker's `ViewAnnotation` with a `GeoJSONSource`+
// `SymbolLayer`(+`CircleLayer`) pair, per the wayfinder map's z-order
// decisions (SDF icon sprites, native circle transitions for the
// pulse ring). This module is the pure "current state -> GeoJSON" mapping,
// kept separate from MapScreen.tsx's own timers so it's testable without
// rendering the whole screen.

export const SELF_MARKER_SOURCE_ID = 'self-marker-source'
export const SELF_MARKER_BACKGROUND_LAYER_ID = 'self-marker-background-layer'
export const SELF_MARKER_PULSE_LAYER_ID = 'self-marker-pulse-layer'
export const SELF_MARKER_ICON_LAYER_ID = 'self-marker-icon-layer'

export const SELF_MARKER_ICON_ARROW = 'self-marker-arrow'
export const SELF_MARKER_ICON_DOT = 'self-marker-dot'

// Same cadence `useAnimatedPosition`'s own tween already runs at; a
// separate timer (not a push on every `Animated` frame) reads whatever it
// currently holds and pushes into the source's `data` prop, by
// design — re-serializing GeoJSON on every animation frame would be far
// more native-bridge traffic than this marker's own motion needs.
export const SELF_MARKER_UPDATE_INTERVAL_MS = 100

// Matches `usePulse()`'s existing 1200ms cycle (MapMarkers.tsx) as the
// unit of time. MapScreen flips a shared `markerPulsePhase` state on this cadence
// and both pulse rings read it as a plain paint constant, letting each CircleLayer
// paint property's own `*Transition` animate between the two values natively — a
// *symmetric* grow/shrink breathing pulse (2400ms full period) rather than an
// asymmetric "grow then instantly reset" sawtooth (GL layer transitions apply the
// same duration in both directions). NB: the phase must NOT be a data-driven
// `['get','pulsePhase']` value — a transition on a data-driven property crashes
// maplibre v11 natively (see MapScreen's pulse layers), which is why it's a plain
// constant here and no `pulsePhase` feature property exists.
export const SELF_MARKER_PULSE_INTERVAL_MS = 1200

// Matches MapMarkers.tsx's now-removed `SELF_CIRCLE_SIZE` (28px diameter) and
// `selfDot`'s `borderWidth: 3` — the always-visible colored circle+border
// behind the directional icon.
export const SELF_MARKER_BACKGROUND_RADIUS = 14
export const SELF_MARKER_BACKGROUND_STROKE_WIDTH = 3

// Matches the removed `selfPulseRing`'s `borderWidth: 2` and its
// `Animated.Value` interpolation ranges (`scale`: 1 -> 2.2 of the 28px ring,
// `opacity`: 0.5 -> 0).
export const SELF_MARKER_PULSE_RING_STROKE_WIDTH = 2
export const SELF_MARKER_PULSE_RADIUS_START = SELF_MARKER_BACKGROUND_RADIUS
export const SELF_MARKER_PULSE_RADIUS_END = SELF_MARKER_BACKGROUND_RADIUS * 2.2
export const SELF_MARKER_PULSE_OPACITY_START = 0.5
export const SELF_MARKER_PULSE_OPACITY_END = 0

// The registered sprites are 64x64 (see assets/map-icons/README.md); scaled
// down to roughly the same on-screen footprint the removed `Navigation2
// size={16}` glyph had.
export const SELF_MARKER_ICON_SIZE = 16 / 64

export interface SelfMarkerFeatureProperties {
	rotation: number
	icon: typeof SELF_MARKER_ICON_ARROW | typeof SELF_MARKER_ICON_DOT
}

export type SelfMarkerFeatureCollection = GeoJSON.FeatureCollection<
	GeoJSON.Point,
	SelfMarkerFeatureProperties
>

// The memoised collection plus the inputs it was built from.
export interface SelfMarkerMemo {
	collection: SelfMarkerFeatureCollection
	position: LatLon | null
	rotation: number | null
}

function selfMarkerPositionsEqual(a: LatLon | null, b: LatLon | null): boolean {
	if (a === b) return true
	if (!a || !b) return false
	return a.lat === b.lat && a.lon === b.lon
}

// The self-marker source is refreshed on a 100ms timer, and
// `buildSelfMarkerFeatureCollection` always allocates a fresh object — so for a stationary
// Moyen MapScreen re-rendered and re-uploaded identical geometry 10×/s, serialising a
// Fabric mount item onto the Java heap each time. Backgrounded, no vsync drains that queue
// (~29k items over a 48-min run), and the first frame at resume OOMs trying to flush it.
// This returns the *previous* memo — hence the same `.collection` reference — when neither
// the position nor the rotation changed since it was last built, so an unchanged tick
// produces no new state and no re-upload. Pure (the caller holds the memo in a ref), so it
// stays unit-testable without rendering the screen.
export function nextSelfMarkerMemo(
	previous: SelfMarkerMemo | null,
	position: LatLon | null,
	rotation: number | null,
): SelfMarkerMemo {
	if (
		previous &&
		rotation === previous.rotation &&
		selfMarkerPositionsEqual(previous.position, position)
	) {
		return previous
	}
	return {
		collection: buildSelfMarkerFeatureCollection(position, rotation),
		// Snapshot the position by value: the caller (MapScreen's animated self position)
		// passes a *stable object mutated in place* every frame, so storing the reference
		// would mean comparing it against its own future value next tick and never seeing a
		// move. A frozen copy is what makes the equality check meaningful.
		position: position ? { lat: position.lat, lon: position.lon } : null,
		rotation,
	}
}

// The self-marker icon layer is viewport-aligned, so its
// `icon-rotate` is a screen-relative angle: the fused heading minus whatever
// bearing the camera (basemap) already applies. In Navigation/heading-up mode
// the camera bearing equals the heading, so this is 0 — the arrow points to the
// top of the screen "by construction". In north-up mode the camera bearing is 0,
// so it's the raw heading — the arrow points to the real cap. `null` heading (no
// reading yet) yields `null`, rendered as the rotation-invariant dot sprite.
export function computeSelfMarkerRotation(
	selfHeading: number | null,
	cameraBearing: number,
): number | null {
	return selfHeading === null ? null : selfHeading - cameraBearing
}

// `position: null` (no reading yet, or the reading was lost) yields an empty
// FeatureCollection — same "render nothing" behavior the old
// `{lastReading && animatedSelfPosition && <ViewAnnotation>...}` conditional
// had, just expressed as an empty source rather than a conditionally-absent
// React element.
export function buildSelfMarkerFeatureCollection(
	position: LatLon | null,
	rotation: number | null,
): GeoJSON.FeatureCollection<GeoJSON.Point, SelfMarkerFeatureProperties> {
	if (!position) {
		return { type: 'FeatureCollection', features: [] }
	}
	return {
		type: 'FeatureCollection',
		features: [
			{
				type: 'Feature',
				geometry: { type: 'Point', coordinates: [position.lon, position.lat] },
				properties: {
					// 0 reads identically to "no rotation" for the dot sprite (circular,
					// rotation-invariant) — `null` heading maps to 0 rather than needing
					// a second nullable property no layer style actually branches on.
					rotation: rotation ?? 0,
					icon: rotation === null ? SELF_MARKER_ICON_DOT : SELF_MARKER_ICON_ARROW,
				},
			},
		],
	}
}
