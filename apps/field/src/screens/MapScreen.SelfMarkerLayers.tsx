import { GeoJSONSource, Images, Layer } from '@maplibre/maplibre-react-native'

import { COMET_LAYER_ID, COMET_SOURCE_ID, withAlpha } from '../lib/comet-trail'
import {
	SELF_MARKER_BACKGROUND_LAYER_ID,
	SELF_MARKER_BACKGROUND_RADIUS,
	SELF_MARKER_BACKGROUND_STROKE_WIDTH,
	SELF_MARKER_ICON_ARROW,
	SELF_MARKER_ICON_DOT,
	SELF_MARKER_ICON_LAYER_ID,
	SELF_MARKER_ICON_SIZE,
	SELF_MARKER_PULSE_INTERVAL_MS,
	SELF_MARKER_PULSE_LAYER_ID,
	SELF_MARKER_PULSE_OPACITY_END,
	SELF_MARKER_PULSE_OPACITY_START,
	SELF_MARKER_PULSE_RADIUS_END,
	SELF_MARKER_PULSE_RADIUS_START,
	SELF_MARKER_PULSE_RING_STROKE_WIDTH,
	SELF_MARKER_SOURCE_ID,
} from '../lib/self-marker-feature'
import { mapColors } from '../theme/map-colors'

// SDF sprites for the self-marker's SymbolLayer (see
// assets/map-icons/README.md for how these were generated). One plain
// white-on-transparent PNG per shape is enough
// — tinted/rotated per-feature via the layer's own data-driven iconColor/
// iconRotate, not baked per color/rotation combination).
const SELF_MARKER_IMAGES = {
	[SELF_MARKER_ICON_ARROW]: {
		source: require('../assets/map-icons/self-marker-arrow.png'),
		sdf: true,
	},
	[SELF_MARKER_ICON_DOT]: {
		source: require('../assets/map-icons/self-marker-dot.png'),
		sdf: true,
	},
}

// Same duration in both directions (native CircleLayer transitions
// have no separate enter/exit timing), applied to whichever paint property
// each pulse layer animates — see self-marker-feature.ts's own comment on why
// this reads as a symmetric breathing pulse rather than today's asymmetric
// "grow then instantly reset" sawtooth.
const SELF_MARKER_PULSE_TRANSITION = { duration: SELF_MARKER_PULSE_INTERVAL_MS, delay: 0 }

interface Props {
	navigationMode: boolean
	cometGeoJSON: GeoJSON.FeatureCollection
	selfMarkerGeoJSON: GeoJSON.FeatureCollection
	markerPulsePhase: 0 | 1
}

// The GPS comet trail and the self-marker's own animated icon +
// pulse ring, extracted out of MapScreen's own JSX as a thin, purely
// presentational wrapper: `cometGeoJSON` (useSelfMarkerAnimation) and
// `selfMarkerGeoJSON` (MapScreen's own throttled position/rotation bridge)
// are passed down as-is — this component must never recompute either (see
// MapScreen's own comment on referential stability and the OOM crash a fresh
// FeatureCollection reference per render caused).
export function MapScreenSelfMarkerLayers({
	navigationMode,
	cometGeoJSON,
	selfMarkerGeoJSON,
	markerPulsePhase,
}: Props) {
	return (
		<>
			{/* GPS comet: the recent real path, faded from a transparent
			tail to a near-opaque head in the route blue, drawn *below* the
			self-marker (declared before it) and only while navigating. Needs
			`lineMetrics` for the `line-progress`-driven gradient. */}
			{navigationMode && cometGeoJSON.features.length > 0 && (
				<GeoJSONSource id={COMET_SOURCE_ID} data={cometGeoJSON} lineMetrics>
					<Layer
						id={COMET_LAYER_ID}
						type="line"
						layout={{ 'line-cap': 'round', 'line-join': 'round' }}
						paint={{
							'line-width': 5,
							'line-gradient': [
								'interpolate',
								['linear'],
								['line-progress'],
								0,
								withAlpha(mapColors.comet, 0),
								1,
								withAlpha(mapColors.comet, 0.85),
							],
						}}
					/>
				</GeoJSONSource>
			)}
			<Images images={SELF_MARKER_IMAGES} />
			<GeoJSONSource id={SELF_MARKER_SOURCE_ID} data={selfMarkerGeoJSON}>
				{/* Always-visible colored circle + card-colored border — matches
				the removed `selfDot` View's 28px/3px-border styling exactly,
				natively (no JS-driven transition needed, this part never pulses
				or animates on its own). */}
				<Layer
					id={SELF_MARKER_BACKGROUND_LAYER_ID}
					type="circle"
					paint={{
						'circle-radius': SELF_MARKER_BACKGROUND_RADIUS,
						'circle-color': mapColors.self,
						'circle-stroke-width': SELF_MARKER_BACKGROUND_STROKE_WIDTH,
						'circle-stroke-color': mapColors.symbolWhite,
					}}
				/>
				{/* The pulsing ring: a stroke-only circle whose radius and
				stroke opacity both animate natively between the two `pulsePhase`
				states (`circleRadiusTransition`/`circleStrokeOpacityTransition`),
				rather than a `ViewAnnotation`'s `Animated.View` (which only
				actually animated on iOS — see MapMarkers.tsx's own comment on
				this exact platform gap, now fixed here). */}
				<Layer
					id={SELF_MARKER_PULSE_LAYER_ID}
					type="circle"
					// Constants driven by the global `markerPulsePhase` (both rings breathe
					// in sync), NOT a data-driven `['get','pulsePhase']` expression: a
					// paint `-transition` on a data-driven property crashes maplibre v11
					// natively — see MapScreen.MarkerLayers.tsx's own marker pulse layer
					// for the full rationale.
					paint={{
						'circle-radius':
							markerPulsePhase === 1
								? SELF_MARKER_PULSE_RADIUS_END
								: SELF_MARKER_PULSE_RADIUS_START,
						'circle-radius-transition': SELF_MARKER_PULSE_TRANSITION,
						'circle-color': 'transparent',
						'circle-stroke-width': SELF_MARKER_PULSE_RING_STROKE_WIDTH,
						'circle-stroke-color': mapColors.self,
						'circle-stroke-opacity':
							markerPulsePhase === 1
								? SELF_MARKER_PULSE_OPACITY_END
								: SELF_MARKER_PULSE_OPACITY_START,
						'circle-stroke-opacity-transition': SELF_MARKER_PULSE_TRANSITION,
					}}
				/>
				{/* The directional glyph (or a plain dot before any heading has
				resolved) — tinted/rotated per-feature via one registered
				sprite each, not one PNG per color/rotation. */}
				<Layer
					id={SELF_MARKER_ICON_LAYER_ID}
					type="symbol"
					layout={{
						'icon-image': ['get', 'icon'],
						'icon-rotate': ['get', 'rotation'],
						'icon-size': SELF_MARKER_ICON_SIZE,
						'icon-allow-overlap': true,
						// viewport-aligned, not `map`: the icon's `rotation` is
						// already `selfHeading − cameraBearing` (see `selfMarkerRotation`
						// in MapScreen), a screen-relative angle. With `map` alignment the
						// basemap's own heading-up rotation was applied *on top*, so a ≈0
						// rotation spun the arrow with the map instead of holding it
						// screen-up. Viewport alignment makes `icon-rotate`
						// screen-relative, so 0 = points up (heading-up) and raw heading =
						// points to the cap (north-up).
						'icon-rotation-alignment': 'viewport',
					}}
					paint={{ 'icon-color': mapColors.symbolWhite }}
				/>
			</GeoJSONSource>
		</>
	)
}
