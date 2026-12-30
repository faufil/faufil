import { type RefObject, useMemo } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import {
	BILLBOARD_RING_PX,
	type BillboardPlacement,
	unfanMoyens,
} from '@/lib/asset-billboard-layout'
import {
	type LabelAnchor,
	type LabelObstacle,
	type LabelPlacement,
	defaultLabelPlacement,
	layoutMarkerLabels,
} from '@/lib/asset-label-layout'
import { type SpiderfyScreenPoint, groupCollidingMarkers } from '@/lib/asset-spiderfy'
import { useLabelFontsReady } from '@/lib/marker-label-fonts'
import { lonLatLookup } from '@/lib/marker-location'
import { MARKER_COLLISION_PX, markerRefKey } from '@/lib/marker-ref-key'
import { markerScreenPoints } from '@/lib/marker-screen-points'

import { billboardPlacements } from './billboard-placements'
import type { PoiRow } from './dialogs'
import type { MarkerMeasure } from './map-measure/measure-pick-context'
import { aimSpot, markerDot, spotObstacles } from './map-measure/measure-spots'
import * as size from './marker-label-sizes'
import type { AssetRow, LivePosition } from './operation-map-types'
import { useAssetMarkerName } from './use-asset-marker-name'

const LONE_MARKER = { anchor: { x: 0, y: 0 }, separationPx: MARKER_COLLISION_PX }
const NO_BILLBOARDS = new Map<string, BillboardPlacement>()
const NO_ALARMS: ReadonlySet<string> = new Set()

type UseMarkerLayoutParams = {
	mapRef: RefObject<MapRef | null>
	mapLoaded: boolean
	// Bumped on every camera settle so this re-projects at the new zoom; a
	// pan preserves relative pixel distances, so only zoom actually re-groups/re-lays-out.
	viewportVersion: number
	markerPositions: Record<string, LivePosition>
	assetById: Map<string, AssetRow>
	pois: PoiRow[] | undefined
	showAssetLabels: boolean
	showPoiLabels: boolean
	hoveredAssetId: string | null | undefined
	hoveredPoiId: string | null
	selectedAssetIds: Set<string>
	// Extra footprint of a badged Moyen (asset id → px).
	assetPadById: ReadonlyMap<string, number>
	shown3d?: boolean // Moyens leave the fan for their panel
	alarmedAssetIds?: ReadonlySet<string>
	measure?: MarkerMeasure // The time beside the name widens the label, its values are in the way
}

// Marker piles and name declutter (decision 6): which Moyens ∪ POI
// project close enough to count as one pile, and where each name ends up. Both stages
// `map.project()` the same positions, so they're one hook.
export function useMarkerLayout({
	mapRef,
	mapLoaded,
	viewportVersion,
	markerPositions,
	assetById,
	pois,
	showAssetLabels,
	showPoiLabels,
	hoveredAssetId,
	hoveredPoiId,
	selectedAssetIds,
	assetPadById,
	shown3d = false,
	alarmedAssetIds = NO_ALARMS,
	measure,
}: UseMarkerLayoutParams) {
	// `markerPositions` only grows: a deleted Asset's row lingers there with no removal
	// event, so without this filter its marker would keep rendering (blank name).
	const markers = useMemo(
		() => Object.values(markerPositions).filter((position) => assetById.has(position.assetId)),
		[markerPositions, assetById],
	)
	const markerById = useMemo(
		() => new Map(markers.map((marker) => [marker.assetId, marker])),
		[markers],
	)
	// Only geolocated POI enter the collision set, as in the render loop.
	const poisWithPosition = useMemo(
		() =>
			(pois ?? []).filter(
				(poi): poi is PoiRow & { lat: number; lon: number } => poi.lat !== null && poi.lon !== null,
			),
		[pois],
	)
	const labelFontsReady = useLabelFontsReady()
	const markerName = useAssetMarkerName()
	const poiPositionById = useMemo(
		() => new Map(poisWithPosition.map((poi) => [poi.id, poi])),
		[poisWithPosition],
	)

	// Group co-located markers (Moyens ∪ POI) in screen space, so every pile
	// is permanently fanned out (decision 2). Re-projects when the camera settles (`viewportVersion`: `map.project` depends on the camera) or
	// markers move; before the map is ready every marker is its own singleton.
	// biome-ignore lint/correctness/useExhaustiveDependencies: viewportVersion re-triggers the camera-dependent map.project() projection; see comment above
	const markerClusters = useMemo(() => {
		const map = mapRef.current
		const refKeys = [
			...markers.map((marker) => markerRefKey('asset', marker.assetId)),
			...poisWithPosition.map((poi) => markerRefKey('poi', poi.id)),
		]
		if (!map || !mapLoaded) {
			return refKeys.map((key) => ({ ids: [key], ...LONE_MARKER }))
		}
		const points: SpiderfyScreenPoint[] = [
			...markers.map((marker) => {
				const { x, y } = map.project([marker.lon, marker.lat])
				const padPx = assetPadById.get(marker.assetId)
				return { id: markerRefKey('asset', marker.assetId), x, y, padPx }
			}),
			...poisWithPosition.map((poi) => {
				const projected = map.project([poi.lon, poi.lat])
				return { id: markerRefKey('poi', poi.id), x: projected.x, y: projected.y }
			}),
		]
		const clusters = groupCollidingMarkers(points, MARKER_COLLISION_PX)
		return shown3d ? unfanMoyens(clusters) : clusters
	}, [markers, poisWithPosition, assetPadById, mapLoaded, viewportVersion, shown3d])

	// Déconfliction des noms (Moyens ∪ POI) : on projette chaque
	// marqueur *rendu* en pixels écran et on choisit pour chacun une place libre autour de sa
	// pastille (`asset-label-layout.ts`). Recalculée sur `viewportVersion`, comme ci-dessus.
	// biome-ignore lint/correctness/useExhaustiveDependencies: viewportVersion re-déclenche la projection map.project(), dépendante de la caméra ; labelFontsReady, la mesure des noms une fois Lato chargé
	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: une passe par genre de marqueur, en miroir du rendu de map-entity-layers.tsx
	const { labels: markerLabelPlacements, billboards } = useMemo(() => {
		const map = mapRef.current
		const measuring =
			!!measure && (!!measure.pick || measure.spots.length > 0 || measure.labels.size > 0)
		if (!map || !mapLoaded) {
			// Carte pas encore prête : rien n'est projetable, donc on rend chaque nom à sa place
			// historique (sous la pastille) plutôt que de le faire disparaître.
			const fallback = defaultLabelPlacement(size.LABEL_HEIGHT_PX, {
				badgeRadius: size.MARKER_BADGE_RADIUS_PX,
			})
			const labels = new Map<string, LabelPlacement>([
				...markers.map((marker): [string, LabelPlacement] => [
					markerRefKey('asset', marker.assetId),
					fallback,
				]),
				...poisWithPosition.map((poi): [string, LabelPlacement] => [
					markerRefKey('poi', poi.id),
					fallback,
				]),
			])
			return { labels, billboards: NO_BILLBOARDS }
		}

		const anchors: LabelAnchor[] = []
		// The markers' own rings in 3D, and while « Mesurer » writes values the markers without a name.
		const rings: LabelObstacle[] = []
		const bare = (x: number, y: number) => measuring && rings.push(markerDot(x, y))
		const addAssetAnchor = (position: LivePosition, x: number, y: number) => {
			const name = markerName(assetById.get(position.assetId)?.name, position)
			// Une étiquette n'est rendue que si les noms sont affichés, si le Moyen est survolé
			// ou s'il a un temps de « Mesurer » : inutile de réserver de la place aux autres.
			const measured = measure?.labels.get(position.assetId)
			if (!name || !(showAssetLabels || hoveredAssetId === position.assetId || measured)) {
				return bare(x, y)
			}
			anchors.push({
				id: markerRefKey('asset', position.assetId),
				x,
				y,
				...size.assetLabelWidths(name, measured),
				height: size.LABEL_HEIGHT_PX,
				priority:
					hoveredAssetId === position.assetId ? 2 : selectedAssetIds.has(position.assetId) ? 1 : 0,
				markerRadius: size.MARKER_BADGE_RADIUS_PX + (assetPadById.get(position.assetId) ?? 0),
			})
		}
		const addPoiAnchor = (poi: PoiRow & { lat: number; lon: number }, x: number, y: number) => {
			if (!(showPoiLabels || hoveredPoiId === poi.id)) return bare(x, y)
			anchors.push({
				id: markerRefKey('poi', poi.id),
				x,
				y,
				width: size.poiLabelWidth(poi.name),
				height: size.LABEL_HEIGHT_PX,
				priority: hoveredPoiId === poi.id ? 2 : 0,
			})
		}

		// Each marker where map-entity-layers.tsx draws it. In 3D a Moyen's ring is an
		// obstacle for the POI names, and its own label is a panel, placed after them.
		const points = markerScreenPoints(
			markerClusters,
			lonLatLookup(markerById, poiPositionById),
			(at) => map.project([at.lon, at.lat]),
		)
		for (const { ref, x, y } of points) {
			const position = ref.kind === 'asset' ? markerById.get(ref.id) : undefined
			const poi = ref.kind === 'poi' ? poiPositionById.get(ref.id) : undefined
			if (poi) addPoiAnchor(poi, x, y)
			if (position && shown3d)
				rings.push({ x, y, width: BILLBOARD_RING_PX, height: BILLBOARD_RING_PX })
			else if (position) addAssetAnchor(position, x, y)
		}
		const aim = measure?.aimFrom ? aimSpot(measure.aimFrom, map.getCenter()) : []
		const spots = [...(measure?.spots ?? []), ...aim]
		const labels = layoutMarkerLabels(anchors, {
			badgeRadius: size.MARKER_BADGE_RADIUS_PX,
			obstacles: [...rings, ...spotObstacles(spots, (at) => map.project(at))],
		})
		const billboards = shown3d
			? billboardPlacements({
					...{ points, labelPlacements: labels, markerById, assetById, poiPositionById },
					...{ markerName, showAssetLabels, hoveredAssetId, selectedAssetIds, alarmedAssetIds },
				})
			: NO_BILLBOARDS
		return { labels, billboards }
	}, [
		markerClusters,
		markers,
		poisWithPosition,
		poiPositionById,
		markerById,
		assetById,
		showAssetLabels,
		showPoiLabels,
		hoveredAssetId,
		hoveredPoiId,
		selectedAssetIds,
		assetPadById,
		mapLoaded,
		viewportVersion,
		labelFontsReady,
		markerName,
		shown3d,
		alarmedAssetIds,
		measure,
	])

	return {
		markers,
		markerById,
		poisWithPosition,
		poiPositionById,
		markerClusters,
		markerLabelPlacements,
		billboardPlacements: billboards,
	}
}
