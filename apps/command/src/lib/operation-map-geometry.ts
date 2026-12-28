import type {
	RouteGeometry,
	ZoneFeatureProperties,
	ZoneTypeInput as ZoneTypeStyleInput,
} from '@faufil/domain'
import { type ZoneInput as SharedZoneInput, buildZoneFeatureCollection } from '@faufil/domain'

import { hasRenderableLineGeometry, maskTravelledPortion } from './route-visualization'

// Pure GeoJSON transforms extracted out of operation-map.tsx's `OperationMap`
// component, so each can be tested without mounting the map. Structural (not
// RouterOutputs-typed) inputs on purpose: these functions don't care which tRPC
// procedure a row came from, only the fields they actually read.

export interface ZoneInput extends SharedZoneInput {
	status: string
}

export type { ZoneTypeStyleInput }

// A `levée` Zone disappears from the map entirely (no distinct rendering for it
// yet), so only `actif` Zones ever reach the GeoJSON
// source, which also means only those are ever clickable for the context menu.
// The Zone currently being edited is excluded too — its live-dragged geometry is
// drawn by terra-draw instead, and rendering both would double it up.
//
// The "rows -> styled GeoJSON" transform itself moved to
// `@faufil/domain`'s `buildZoneFeatureCollection`, shared with App Terrain;
// this wrapper only owns the two App PC-specific filters above and re-adds
// `Feature.id` (App Terrain's own consumer has no use for it).
export function buildActiveZonesGeoJSON(
	zones: ReadonlyArray<ZoneInput>,
	zoneTypeById: ReadonlyMap<string, ZoneTypeStyleInput | undefined>,
	editingZoneId: string | null,
): GeoJSON.FeatureCollection<GeoJSON.Polygon, ZoneFeatureProperties> & {
	features: (GeoJSON.Feature<GeoJSON.Polygon, ZoneFeatureProperties> & { id: string })[]
} {
	const activeZones = zones.filter((zone) => zone.status === 'actif' && zone.id !== editingZoneId)
	const collection = buildZoneFeatureCollection(
		activeZones,
		zoneTypeById as Map<string, ZoneTypeStyleInput>,
	)
	return {
		type: collection.type,
		features: collection.features.map((feature) => ({ ...feature, id: feature.properties.zoneId })),
	}
}

export interface PoiAssignmentRouteInput {
	poiAssignmentId: string
	status: string
	geometry: RouteGeometry | null
	durationSeconds: number | null
	distanceMeters: number | null
}

export interface ActivePoiAssignmentInput {
	id: string
	assetId: string
	poiId: string | null
	targetAssetId: string | null
	arrivedAt: string | Date | null
}

export interface RouteLinesGeoJSONParams {
	routes: ReadonlyArray<PoiAssignmentRouteInput>
	activeAssignmentById: ReadonlyMap<string, ActivePoiAssignmentInput>
	assetById: ReadonlyMap<string, { statusId: string } | undefined>
	statusById: ReadonlyMap<string, { color: string } | undefined>
	selectedAssetIds: ReadonlySet<string>
	hoveredAssetId: string | null | undefined
	positions: Readonly<Record<string, { lat: number; lon: number } | undefined>>
}

// §5.4 — only `status: 'ok'` routes carry a geometry; `not_found`/`unavailable` ones are
// surfaced in AssignAssetsToPoiDialog instead (no line to draw for them).
// §2.1/§2.2/§2.3 — three render tiers, not two: `arrivedAt` already set excludes the
// route entirely ("Un Moyen arrivé... n'affiche aucun itinéraire", the spec's stand-in
// for a fixed "SUR SITE" status this codebase's Asset Status is too freely
// per-Operation-configurable to check by label); of the rest, a hovered/selected Asset's
// route renders premium (`isFocused`, full opacity+width, animated, ETA badge),
// everything else defaults to the simplified DefaultView look (thin, 50% opacity, no
// animation, no badge) unless something *else* is focused, in which case it drops
// further to the 40% "attenuated" tier (§2.3).
export function buildRouteLinesGeoJSON({
	routes,
	activeAssignmentById,
	assetById,
	statusById,
	selectedAssetIds,
	hoveredAssetId,
	positions,
}: RouteLinesGeoJSONParams) {
	return {
		type: 'FeatureCollection' as const,
		features: routes
			.filter(
				(route): route is PoiAssignmentRouteInput & { geometry: RouteGeometry } =>
					route.status === 'ok' && route.geometry !== null,
			)
			.filter((route) => activeAssignmentById.get(route.poiAssignmentId)?.arrivedAt == null)
			// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one route mapped to one Feature, each branch is a styling choice on that route
			.map((route) => {
				const assignment = activeAssignmentById.get(route.poiAssignmentId)
				const asset = assignment ? assetById.get(assignment.assetId) : undefined
				const status = asset ? statusById.get(asset.statusId) : undefined
				const color = status?.color ?? '#2563eb'
				const isFocused =
					(assignment?.assetId != null && selectedAssetIds.has(assignment.assetId)) ||
					assignment?.assetId === hoveredAssetId
				const hasAnyFocus =
					selectedAssetIds.size > 0 || (hoveredAssetId !== null && hoveredAssetId !== undefined)
				const isAttenuated = hasAnyFocus && !isFocused
				const opacity = isFocused ? 1 : isAttenuated ? 0.4 : 0.5
				const width = isFocused ? 3.5 : 2

				// Mask the portion of the route already travelled by the dispatched
				// Asset.
				const dispatchedPosition = assignment?.assetId ? positions[assignment.assetId] : undefined
				const geometry = maskTravelledPortion(route.geometry, dispatchedPosition)

				return {
					type: 'Feature' as const,
					id: route.poiAssignmentId,
					geometry,
					properties: {
						id: route.poiAssignmentId,
						color,
						opacity,
						width,
						isFocused,
						isAttenuated,
						durationSeconds: route.durationSeconds ?? null,
						distanceMeters: route.distanceMeters ?? null,
						poiId: assignment?.poiId ?? null,
						// A mobile destination: the ETA badge below swaps its
						// POI click-through for a Navigation glyph when this is set.
						targetAssetId: assignment?.targetAssetId ?? null,
						assetId: assignment?.assetId ?? null,
					},
				}
			})
			// Never hand a degenerate (< 2 valid vertices) LineString to the route
			// layers/ETA-badge midpoint below — a route can degenerate after masking
			// (Asset at destination) or from a 0/1-point routing result; either way it has
			// nothing to draw, so drop it from the source.
			.filter((feature) => hasRenderableLineGeometry(feature.geometry)),
	}
}
