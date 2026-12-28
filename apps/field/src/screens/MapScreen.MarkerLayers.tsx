import {
	GeoJSONSource,
	type GeoJSONSourceRef,
	Images,
	Layer,
	type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native'
import type { RefObject } from 'react'
import type { NativeSyntheticEvent } from 'react-native'

import { DANGER_BADGE_LAYER, DANGER_ICON_LAYER } from '../lib/danger-marker-layers'
import {
	MARKER_BACKGROUND_LAYER_ID,
	MARKER_BACKGROUND_RADIUS,
	MARKER_CLUSTER_CIRCLE_LAYER_ID,
	MARKER_CLUSTER_MAX_ZOOM,
	MARKER_CLUSTER_PROPERTIES,
	MARKER_CLUSTER_RADIUS,
	MARKER_CLUSTER_RADIUS_LARGE,
	MARKER_CLUSTER_RADIUS_MEDIUM,
	MARKER_CLUSTER_RADIUS_SMALL,
	MARKER_ICON_LAYER_ID,
	MARKER_PULSE_LAYER_ID,
	MARKER_PULSE_OPACITY_END,
	MARKER_PULSE_OPACITY_START,
	MARKER_PULSE_RADIUS_END,
	MARKER_PULSE_RADIUS_START,
	MARKER_SOURCE_ID,
	UNSYNCED_RING_LAYER_ID,
	UNSYNCED_RING_RADIUS,
	UNSYNCED_RING_STROKE_WIDTH,
} from '../lib/marker-feature'
import { MARKER_IMAGES } from '../lib/marker-images'
import {
	SELF_MARKER_PULSE_INTERVAL_MS,
	SELF_MARKER_PULSE_RING_STROKE_WIDTH,
} from '../lib/self-marker-feature'
import { TOUR_MARKER } from '../lib/tour-marker'
import { type MapLabelInk, mapColors } from '../theme/map-colors'
import { MapScreenMarkerLabelLayers } from './MapScreen.LabelLayers'

// Same duration in both directions (native CircleLayer transitions have no
// separate enter/exit timing) — see self-marker-feature.ts's own comment on why this
// reads as a symmetric breathing pulse rather than a "grow then instantly reset"
// sawtooth. A local const, not shared by reference with MapScreen.SelfMarkerLayers.tsx's
// own identical-value one: each layer's paint only needs the same *value*.
const MARKER_PULSE_TRANSITION = { duration: SELF_MARKER_PULSE_INTERVAL_MS, delay: 0 }

interface Props {
	markerSourceRef: RefObject<GeoJSONSourceRef | null>
	markerGeoJSON: GeoJSON.FeatureCollection
	onMarkerPress: (event: NativeSyntheticEvent<PressEventWithFeatures>) => void
	markerPulsePhase: 0 | 1
	labelInk: MapLabelInk
}

// Moyen+POI markers, migrated off ViewAnnotation onto one shared
// GeoJSONSource+SymbolLayer (+ a separate CircleLayer for the dispatched-POI
// pulse ring, reusing the self-marker's native-transition pattern).
// Extracted out of MapScreen's own JSX as a thin, purely
// presentational wrapper: `markerGeoJSON` is built by MapScreen
// (buildMapMarkerFeatureCollection) and passed down as-is — this component
// must never recompute it (see MapScreen's own comment on referential
// stability and the OOM crash a fresh FeatureCollection reference per render
// caused).
export function MapScreenMarkerLayers({
	markerSourceRef,
	markerGeoJSON,
	onMarkerPress,
	markerPulsePhase,
	labelInk,
}: Props) {
	return (
		<>
			<Images images={MARKER_IMAGES} />
			<GeoJSONSource
				ref={markerSourceRef}
				id={MARKER_SOURCE_ID}
				data={markerGeoJSON}
				onPress={onMarkerPress}
				// follow-up — native clustering so dense areas collapse
				// overlapping Moyen/POI icons+chips into one count bubble
				// instead of piling them (the per-marker layers below are
				// filtered to unclustered points; the two cluster layers after
				// them render the bubbles). Tapping a bubble zooms in to split
				// it (expandCluster, in MapScreen).
				cluster
				clusterRadius={MARKER_CLUSTER_RADIUS}
				clusterMaxZoom={MARKER_CLUSTER_MAX_ZOOM}
				clusterProperties={MARKER_CLUSTER_PROPERTIES}
			>
				{/* An existing pattern, reused: a stroke-only circle that only ever shows
				for a `hasActiveAssignment` feature (radius/opacity 0 otherwise,
				same "invisible, not absent" trick a `filter` on a mixed-kind
				source would need extra properties for anyway), breathing between
				its start/end radius and opacity as `pulsePhase` flips on
				MapScreen's own repeating timer — same mechanism the self-marker's
				own pulse ring uses, not a one-shot transition. */}
				<Layer
					id={MARKER_PULSE_LAYER_ID}
					type="circle"
					// Only unclustered, actively-dispatched markers pulse (a clustered
					// dispatched POI is signalled by the cluster bubble's amber ring
					// instead). The dispatch gate lives HERE in the filter — not as a
					// data-driven `circle-radius`/`circle-stroke-opacity` — on purpose:
					// maplibre v11's native binding crashes (EXC_BAD_ACCESS / std::bad_alloc
					// in -[MLRNStyle setCircleStrokeOpacity…], on any operation, at
					// mapView:didFinishLoadingStyle:) when a paint *-transition* is set on a
					// *data-driven* property (MapLibre's style spec doesn't support
					// transitions there; older maplibre-RN silently ignored it, v11 segfaults).
					// So the animated radius/opacity below stay plain constants driven by the
					// global `markerPulsePhase`, and the per-feature gate moves to the filter.
					filter={[
						'all',
						['!', ['has', 'point_count']],
						['==', ['get', 'hasActiveAssignment'], true],
					]}
					paint={{
						'circle-radius':
							markerPulsePhase === 1 ? MARKER_PULSE_RADIUS_END : MARKER_PULSE_RADIUS_START,
						'circle-radius-transition': MARKER_PULSE_TRANSITION,
						'circle-color': 'transparent',
						'circle-stroke-width': SELF_MARKER_PULSE_RING_STROKE_WIDTH,
						'circle-stroke-color': mapColors.dispatch,
						'circle-stroke-opacity':
							markerPulsePhase === 1 ? MARKER_PULSE_OPACITY_END : MARKER_PULSE_OPACITY_START,
						'circle-stroke-opacity-transition': MARKER_PULSE_TRANSITION,
					}}
				/>
				{/* The white "chip" behind each marker icon — a filled white circle
				with a thin stroke in the marker's own color (`iconColor`: a POI's
				Type color, or a Moyen's Status color), giving the transparent SDF
				icon a solid, legible ground. Applies to every feature (both POI
				and Moyen are icon markers now), declared before the icon layer so
				the icon draws on top of it. Sits inside the dispatch pulse ring
				above (radius 17 > 14). */}
				<Layer
					id={MARKER_BACKGROUND_LAYER_ID}
					type="circle"
					filter={['!', ['has', 'point_count']]}
					paint={{
						'circle-radius': MARKER_BACKGROUND_RADIUS,
						'circle-color': TOUR_MARKER.chipColor, // Filled for the POI driven to
						'circle-stroke-width': TOUR_MARKER.chipStrokeWidth,
						'circle-stroke-color': ['get', 'iconColor'],
						// 1 for every established marker, lighter for a POI still
						// being created, so "provisional" reads at a glance without a
						// second layer or a second source.
						'circle-opacity': ['get', 'markerOpacity'],
						'circle-stroke-opacity': ['get', 'markerOpacity'],
					}}
				/>
				{/* The explicit "not synced" mark. A lighter paint alone would not
				    do: the provisional marker already uses that, and "any second now"
				    versus "the PC cannot see this" are very different things to someone
				    deciding whether their point got through. Amber while it waits,
				    destructive once the outbox has given up on it. */}
				<Layer
					id={UNSYNCED_RING_LAYER_ID}
					type="circle"
					filter={['all', ['!', ['has', 'point_count']], ['get', 'unsynced']]}
					paint={{
						'circle-radius': UNSYNCED_RING_RADIUS,
						'circle-color': 'transparent',
						'circle-stroke-width': UNSYNCED_RING_STROKE_WIDTH,
						'circle-stroke-color': [
							'case',
							['get', 'unsyncedFailed'],
							mapColors.unsyncedFailed,
							mapColors.dispatch,
						],
					}}
				/>
				<Layer
					id={MARKER_ICON_LAYER_ID}
					type="symbol"
					filter={TOUR_MARKER.iconFilter}
					layout={{
						'icon-image': ['get', 'icon'],
						'icon-size': 20 / 64,
						'icon-allow-overlap': true,
						// No text here: the names live in their own source
						// (MapScreen.LabelLayers.tsx), so a font failure never drops icons.
						'symbol-sort-key': ['get', 'symbolSortKey'],
					}}
					paint={{
						'icon-color': ['get', 'iconColor'],
						'icon-opacity': ['get', 'markerOpacity'],
					}}
				/>
				{/* The danger sign of a dangerous POI, over its icon. */}
				<Layer {...DANGER_BADGE_LAYER} />
				<Layer {...DANGER_ICON_LAYER} />
				{/* Cluster bubble — only rendered for aggregated clusters
				(`point_count`), the complement of the per-marker layers'
				unclustered filter above. Fill is always the dark primary so
				the white count stays legible; a cluster that hides an
				actively-dispatched POI (aggregated as `hasActiveAssignment`
				via clusterProperties) gets a thicker amber ring instead of the
				usual card-colored one, carrying the same urgency a lone
				dispatched POI's pulse does. */}
				<Layer
					id={MARKER_CLUSTER_CIRCLE_LAYER_ID}
					type="circle"
					filter={['has', 'point_count']}
					paint={{
						'circle-color': mapColors.cluster,
						'circle-opacity': 0.92,
						'circle-radius': [
							'step',
							['get', 'point_count'],
							MARKER_CLUSTER_RADIUS_SMALL,
							10,
							MARKER_CLUSTER_RADIUS_MEDIUM,
							50,
							MARKER_CLUSTER_RADIUS_LARGE,
						],
						'circle-stroke-color': [
							'case',
							['>', ['get', 'hasActiveAssignment'], 0],
							mapColors.dispatch,
							mapColors.symbolWhite,
						],
						'circle-stroke-width': ['case', ['>', ['get', 'hasActiveAssignment'], 0], 4, 3],
					}}
				/>
			</GeoJSONSource>
			<MapScreenMarkerLabelLayers markerGeoJSON={markerGeoJSON} ink={labelInk} />
		</>
	)
}
