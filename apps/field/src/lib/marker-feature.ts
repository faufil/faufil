import { ICON_NAMES, type IconName } from '@faufil/domain'
import { mapColors } from '../theme/map-colors'

// Moyen (Asset) and POI markers' shared GeoJSONSource+SymbolLayer, per
// the wayfinder map design (SDF sprites, Source onPress, native
// symbol collision). Pure state -> GeoJSON, kept out of MapScreen.tsx.
//
// Moyens replaced the earlier per-User "teammate" dots: the map now draws one
// icon per Moyen (its Asset Type's icon, tinted by its Status color) instead of
// a dot per crew member — see position.ts's `listMyOrganizationCurrentAssets`.

export const MARKER_SOURCE_ID = 'teammate-poi-marker-source'
export const MARKER_ICON_LAYER_ID = 'teammate-poi-icon-layer'
export const MARKER_PULSE_LAYER_ID = 'poi-dispatch-pulse-layer'
// The white "chip" drawn behind every marker icon (a filled circle with a thin
// stroke in the marker's own color) — gives the otherwise-transparent SDF icon
// a solid, legible ground against a busy basemap. A separate CircleLayer under
// the icon layer on its source, the "one native circle behind a symbol"
// pattern the self-marker already uses (SELF_MARKER_BACKGROUND_LAYER_ID).
export const MARKER_BACKGROUND_LAYER_ID = 'teammate-poi-background-layer'

// Sized so a 20px icon (see MapScreen's `icon-size: 20/64`) sits centered with
// a little padding inside the chip. Stroke matches the self-marker's own 2px
// border weight.
export const MARKER_BACKGROUND_RADIUS = 14
export const MARKER_BACKGROUND_STROKE_WIDTH = 2

// Native GeoJSON clustering (MapLibre/supercluster): in dense areas, nearby
// Moyen/POI markers collapse into a single count bubble rather than piling
// their icons and chips on top of each other. The per-marker layers above are
// filtered to unclustered points (`['!', ['has', 'point_count']]`); these two
// layers render only the aggregated clusters (`['has', 'point_count']`), and a
// cluster tap expands it (getClusterExpansionZoom, see MapScreen).
export const MARKER_CLUSTER_CIRCLE_LAYER_ID = 'teammate-poi-cluster-circle-layer'
export const MARKER_CLUSTER_COUNT_LAYER_ID = 'teammate-poi-cluster-count-layer'
// Cluster radius in px (supercluster's own default) — markers within this
// screen-space distance of each other merge into one cluster.
export const MARKER_CLUSTER_RADIUS = 20
// Above this zoom the source stops clustering and every marker shows
// individually — so repeatedly tapping/zooming into a cluster always resolves
// to the real icons eventually (a responder can reach any individual marker).
export const MARKER_CLUSTER_MAX_ZOOM = 16
// Radii for the cluster bubble, stepped by how many markers it holds (see
// `circle-radius` step expression in MapScreen). Smallest for a 2–9 cluster,
// larger past 10 and 50.
export const MARKER_CLUSTER_RADIUS_SMALL = 16
export const MARKER_CLUSTER_RADIUS_MEDIUM = 20
export const MARKER_CLUSTER_RADIUS_LARGE = 26

// Aggregated onto each generated cluster (supercluster map/reduce): 1 if any
// marker inside it is an actively-dispatched POI, else 0. Lets the cluster
// bubble carry the same amber urgency a lone dispatched POI shows (via a
// thicker amber ring in MapScreen), so a cluster hiding one is still flagged
// rather than looking like an ordinary group. `hasActiveAssignment` is the
// per-feature property set below; `['max', …]` reduces to "any" over 1/0.
export const MARKER_CLUSTER_PROPERTIES = {
	hasActiveAssignment: ['max', ['case', ['get', 'hasActiveAssignment'], 1, 0]],
} as const

// Both a Moyen (Asset) and a POI carry an `IconName`, mapping to a shared
// `poi-<kebab-case>` sprite — the same naming convention
// scripts/generate-marker-icon-sprites.mjs writes (kebabCase there is this
// exact regex). One shape per icon, tinted per-feature via `iconColor` at
// render time, not baked per color. Exported so a test can assert
// lib/marker-images.ts's `MARKER_IMAGES` covers every `IconName` under this key.
export function iconSpriteName(icon: IconName): string {
	return `poi-${icon.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`
}

// A key saved by a newer app version has no sprite in this build:
// fall back to a generic pictogram, as the lists already do.
const KNOWN_ICONS: ReadonlySet<string> = new Set(ICON_NAMES)
function markerSpriteName(icon: IconName, fallback: 'MapPin' | 'Truck'): string {
	return iconSpriteName(KNOWN_ICONS.has(icon) ? icon : fallback)
}

// The rule: an actively-dispatched POI outranks a plain POI, which
// outranks a Moyen — the last name to drop when the native symbol collision
// engine (`textOptional`/`textAllowOverlap: false`) has to hide labels in a
// dense area. Per `symbol-sort-key`'s own style-spec doc, a *lower* value gets
// placement priority once `text-allow-overlap` is false — the reverse of
// "higher wins" — so the highest-priority kind gets the lowest number here.
function sortKeyFor(hasActiveAssignment: boolean, kind: 'moyen' | 'poi'): number {
	if (hasActiveAssignment) return 0
	return kind === 'poi' ? 1 : 2
}

export interface MarkerFeatureProperties {
	// 'pending-poi' is a POI being created, drawn before the server has
	// answered. It is a third kind on purpose rather than a flag on 'poi': every
	// consumer that switches on `kind` (tap handling, destination assignment)
	// then has to name it explicitly to act on it, instead of silently treating
	// it as a real POI.
	kind: 'moyen' | 'poi' | 'pending-poi' | 'unsynced-poi'
	// Only one of these is ever set, matching `kind` — kept as optional fields
	// rather than a union narrowed on `kind`, since GeoJSON properties must
	// round-trip through the native bridge as a flat, serializable object. A
	// pending POI carries neither: it has no server identity to be addressed by.
	moyenAssetId?: string
	poiId?: string
	// The outbox entry a queued marker stands for, so tapping it can offer to
	// cancel the send. Deliberately NOT named `poiId`: everything keyed on that (tap to
	// open, dispatch as destination) must keep ignoring a POI the server has never seen.
	outboxClientId?: string
	icon: string
	iconColor: string
	// Empty string (not omitted) when the relevant label toggle is off, or an
	// unnamed Moyen/POI shouldn't show one — MapLibre's `textOptional`
	// still reserves no space for an empty string, same visual result as
	// `showName` gating the pill's presence entirely under ViewAnnotation.
	name: string
	hasActiveAssignment: boolean
	symbolSortKey: number
	// Drives the icon/chip opacity so a marker still being created reads as
	// provisional at a glance rather than as an established point. A paint value
	// rather than a separate layer: it keeps the source and collision behaviour, with no
	// extra z-order slot to reason about.
	markerOpacity: number
	// A POI sitting in the offline outbox. Distinct from 'pending-poi', which
	// means "any second now": this one means the command post cannot see it, possibly
	// for a long time, so it carries an explicit mark rather than only a lighter paint.
	unsynced: boolean
	// The outbox gave up on it (a refusal no retry can fix). Still drawn — it must stay
	// on screen until its author deals with it — but marked differently from one that is
	// merely waiting.
	unsyncedFailed: boolean
	// Fraîcheur, per entity: this Moyen's last known position is older
	// than `STALE_AFTER_MS`, so the icon on the map is a souvenir rather than a report.
	// Only ever true for a `moyen`: reference data (POIs, Zones) has no Fraîcheur at
	// all — a POI placed three hours ago is not stale, it is old,
	// and marking it would be noise on top of an invented second threshold.
	//
	// Distinct from `unsynced`, which is about *our* point not reaching the PC. This is
	// about *their* position not reaching us — the "en ligne + périmé" case the ADR
	// calls the most dangerous, because the Liaison banner is silent and the map still
	// looks authoritative.
	stale: boolean
	// Draws the danger sign (lib/danger-marker-layers.ts). Only ever true for a `poi`.
	dangerous: boolean
}

export interface MoyenMarkerInput {
	assetId: string
	name: string
	lat: number
	lon: number
	icon: IconName
	// The Moyen's Status color — an Asset Type carries no color of its own (see
	// position.ts's `listMyOrganizationCurrentAssets`), so the marker is tinted
	// by the Asset's Status instead (available/engaged/…).
	color: string
	// Whether this Moyen's position has gone past the shared freshness
	// threshold (`getPresenceTier` in @faufil/domain). Optional so every existing
	// caller and fixture keeps compiling as "fresh".
	stale?: boolean
}

export interface PoiMarkerInput {
	id: string
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
	hasActiveAssignment: boolean
	dangerous?: boolean
}

// Combines both marker kinds into one FeatureCollection — one shared
// GeoJSONSource+SymbolLayer per the ticket's own acceptance criteria ("One
// GeoJSONSource+SymbolLayer for Moyens + POI combined"), not two sources
// that would each need their own z-order slot.
// A POI being created, with no server identity yet.
export interface PendingPoiMarkerFeatureInput {
	clientId: string
	name: string
	lat: number
	lon: number
	icon: IconName
	color: string
}

// A queued creation, waiting for the network.
export interface UnsyncedPoiMarkerFeatureInput extends PendingPoiMarkerFeatureInput {
	failed: boolean
}

export function buildMarkerFeatureCollection(
	moyens: MoyenMarkerInput[],
	pois: PoiMarkerInput[],
	showMoyenLabels: boolean,
	showPoiLabels: boolean,
	// Optional so every existing call site (and every test) keeps working
	// unchanged: a screen that creates nothing passes nothing.
	pendingPois: PendingPoiMarkerFeatureInput[] = [],
	// Optional for the same reason: a caller with no outbox passes nothing.
	unsyncedPois: UnsyncedPoiMarkerFeatureInput[] = [],
): GeoJSON.FeatureCollection<GeoJSON.Point, MarkerFeatureProperties> {
	const moyenFeatures: GeoJSON.Feature<GeoJSON.Point, MarkerFeatureProperties>[] = moyens.map(
		(moyen) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [moyen.lon, moyen.lat] },
			properties: {
				kind: 'moyen',
				moyenAssetId: moyen.assetId,
				icon: markerSpriteName(moyen.icon, 'Truck'),
				iconColor: moyen.color,
				name: showMoyenLabels ? moyen.name : '',
				hasActiveAssignment: false,
				symbolSortKey: sortKeyFor(false, 'moyen'),
				// Reuses the existing per-feature opacity rather than adding a second
				// visual mechanism — the same reasoning the provisional marker used.
				markerOpacity: moyen.stale ? STALE_MARKER_OPACITY : 1,
				unsynced: false,
				unsyncedFailed: false,
				stale: Boolean(moyen.stale),
				dangerous: false,
			},
		}),
	)
	const poiFeatures: GeoJSON.Feature<GeoJSON.Point, MarkerFeatureProperties>[] = pois.map(
		(poi) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [poi.lon, poi.lat] },
			properties: {
				kind: 'poi',
				poiId: poi.id,
				icon: markerSpriteName(poi.icon, 'MapPin'),
				// An active dispatch switches to the amber "assigned"
				// treatment, same as the removed PoiMarker's own `markerColor`.
				iconColor: poi.hasActiveAssignment ? POI_DISPATCH_COLOR : poi.color,
				// The "Assignée" badge (carried by `hasActiveAssignment`,
				// rendered by the caller, not this module) stays visible regardless of
				// the toggle, same condition the removed PoiMarker used.
				name: showPoiLabels || poi.hasActiveAssignment ? poi.name : '',
				hasActiveAssignment: poi.hasActiveAssignment,
				symbolSortKey: sortKeyFor(poi.hasActiveAssignment, 'poi'),
				markerOpacity: 1,
				unsynced: false,
				unsyncedFailed: false,
				stale: false,
				dangerous: Boolean(poi.dangerous),
			},
		}),
	)
	const pendingFeatures: GeoJSON.Feature<GeoJSON.Point, MarkerFeatureProperties>[] =
		pendingPois.map((pending) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [pending.lon, pending.lat] },
			properties: {
				kind: 'pending-poi',
				icon: markerSpriteName(pending.icon, 'MapPin'),
				iconColor: pending.color,
				// Always labelled, regardless of the POI-label toggle: the name the user
				// just typed is the confirmation that the right point was created, and it
				// disappears on its own within seconds anyway.
				name: pending.name,
				hasActiveAssignment: false,
				// Same rank as a plain POI — it is about to become one, and demoting it
				// would make it the first label dropped in a dense area, exactly where the
				// reassurance is most wanted.
				symbolSortKey: sortKeyFor(false, 'poi'),
				markerOpacity: PENDING_MARKER_OPACITY,
				unsynced: false,
				unsyncedFailed: false,
				stale: false,
				dangerous: false,
			},
		}))

	const unsyncedFeatures: GeoJSON.Feature<GeoJSON.Point, MarkerFeatureProperties>[] =
		unsyncedPois.map((unsynced) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [unsynced.lon, unsynced.lat] },
			properties: {
				kind: 'unsynced-poi',
				outboxClientId: unsynced.clientId,
				icon: markerSpriteName(unsynced.icon, 'MapPin'),
				iconColor: unsynced.color,
				// Always labelled: an unsynced point is one the responder has to keep track
				// of themselves, and an unlabelled dot is not something you can keep track of.
				name: unsynced.name,
				hasActiveAssignment: false,
				symbolSortKey: sortKeyFor(false, 'poi'),
				markerOpacity: PENDING_MARKER_OPACITY,
				unsynced: true,
				unsyncedFailed: unsynced.failed,
				stale: false,
				dangerous: false,
			},
		}))

	return {
		type: 'FeatureCollection',
		features: [...moyenFeatures, ...poiFeatures, ...pendingFeatures, ...unsyncedFeatures],
	}
}

// Visibly lighter than an established marker, still plainly legible — "being created",
// not "faulty".
export const PENDING_MARKER_OPACITY = 0.6

// Fainter still than a provisional marker: a stale Moyen is the one thing on
// this map that must not read as authoritative. The exact position stays available on
// tap (the detail sheet's "dernier envoi") — this is the glance-level signal.
export const STALE_MARKER_OPACITY = 0.4

// The explicit "not synced" mark: a small ring around the marker chip, drawn only
// for outbox entries. A lighter paint alone is not enough here — the provisional
// marker already uses that, and the two states mean very different things to someone
// deciding whether the command post has seen their point.
export const UNSYNCED_RING_LAYER_ID = 'poi-unsynced-ring-layer'
export const UNSYNCED_RING_RADIUS = 18
export const UNSYNCED_RING_STROKE_WIDTH = 2

// Matches the removed PoiMarker's own pulse ring (MapMarkers.tsx,
// `poiPulseRingSize`/`pulseRing` styles + its `Animated.Value` interpolation:
// `scale`: 1 -> 1.8 of the 34px-diameter (17px radius) POI circle, `opacity`:
// 0.6 -> 0) — same visual range, now driven by a native CircleLayer
// transition instead of an `Animated.View` (which only actually animated on
// iOS, MapMarkers.tsx's own removed comment on that platform gap).
export const MARKER_PULSE_RADIUS_START = 17
export const MARKER_PULSE_RADIUS_END = 17 * 1.8
export const MARKER_PULSE_OPACITY_START = 0.6
export const MARKER_PULSE_OPACITY_END = 0

// The same fixed amber tint the removed PoiMarker (MapMarkers.tsx, now deleted)
// already used for a dispatched POI.
const POI_DISPATCH_COLOR = mapColors.dispatch
