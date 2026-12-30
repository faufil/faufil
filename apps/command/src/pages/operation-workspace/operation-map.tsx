import 'maplibre-gl/dist/maplibre-gl.css'

import type { ZoneGeometry } from '@faufil/domain'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MapRef, ViewStateChangeEvent } from 'react-map-gl/maplibre'

import { LocalizedMap as MapLibreMap } from '@/components/localized-map'
import { buildAttributionSegments } from '@/lib/map-attribution-html'
import { MAP_STYLES } from '@/lib/map-styles'
import { buildActiveZonesGeoJSON } from '@/lib/operation-map-geometry'
import { buildReplayCrewByAssetId, buildReplayPositions } from '@/lib/replay-map-state'
import { isRouteSuggestionNoticeAcknowledged } from '@/lib/route-suggestion-notice'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { useBasemapFallback } from '@/lib/use-basemap-fallback'

import { useOpenAssetSheet } from './asset-sheet/use-asset-sheet-route'
import { CrewShapeLayer } from './crew-shape-layer'
import { DispatchStraightLinesLayer } from './dispatch-straight-lines-layer'
import { initialMapViewState } from './initial-map-view-state'
import { LocatedPointMarker } from './located-point-marker'
import { MapAssetTripLayer } from './map-asset-trip-layer'
import { MapAttributionLine } from './map-attribution-line'
import { MapBoxSelect } from './map-box-select'
import { MapContextMenusPanel } from './map-context-menus-panel'
import { mapDrawSessions } from './map-draw-sessions'
import { MapDrawingOverlays } from './map-drawing-overlays'
import { MapEntityLayers } from './map-entity-layers'
import { MapLayerDrawing } from './map-layer-drawing'
import { MapLayerObjects } from './map-layer-objects'
import { MapMeasureLayer } from './map-measure/map-measure-layer'
import { MapMeasureControls } from './map-measure/map-measure-panel'
import { useOperationMapMeasure } from './map-measure/use-operation-map-measure'
import { MapOverlayNotices } from './map-overlay-notices'
import { MapPointPickBanner, pointPickMapProps } from './map-point-pick'
import { MapReferenceLayers } from './map-reference-layers'
import { MapSourceLayers } from './map-source-layers'
import { useMessageMapBubble } from './message-map-bubble-host'
import type { OperationMapProps } from './operation-map-props'
import { OperationMapSearch } from './operation-map-search'
import { MapCompass, MapControls } from './phone/phone-map-switch'
import { useLayoutMapDisplayPreferences } from './phone/use-layout-map-display-preferences'
import { useMapBottomInset } from './phone/use-map-bottom-inset'
import { usePhoneMap } from './phone/use-phone-map'
import { usePhoneMapGestures } from './phone/use-phone-map-gestures'
import { PositionEstimateLayer } from './position-estimate-layer'
import { ReplayGhostLayer } from './replay-ghost-layer'
import { useBasemapAttributions } from './use-basemap-attributions'
import { useCancelDragOnClick } from './use-cancel-drag-on-click'
import { useFrameImportBatch } from './use-frame-import-batch'
import { useImportBatchMapFilter } from './use-import-batch-map-filter'
import { useLivePositions } from './use-live-positions'
import { useLocateTarget } from './use-locate-target'
import { useMapCamera } from './use-map-camera'
import { useMapCanvasMenu } from './use-map-canvas-menu'
import { useMapContextMenus } from './use-map-context-menus'
import { useMapDismiss } from './use-map-dismiss'
import { useMapMoveEnd } from './use-map-move-end'
import { useMapQuickCreate } from './use-map-quick-create'
import { useMapReferenceLayers } from './use-map-reference-layers'
import { useMapSearchBindings } from './use-map-search-bindings'
import { useMapTerrain } from './use-map-terrain'
import { useMapTrails } from './use-map-trails'
import { useMarkerLayout } from './use-marker-layout'
import { useMoyenMapOverlays } from './use-moyen-map-overlays'
import { useOperationMapMutations } from './use-operation-map-mutations'
import { usePerimeterEditing } from './use-perimeter-editing'
import { usePoiDispatchActions } from './use-poi-dispatch-actions'
import { useRouteLines } from './use-route-lines'
import { useTerrainDragNotice } from './use-terrain-drag-notice'
import { useZoneDrawing } from './use-zone-drawing'
import { readMapView } from './view-center'
import { useOptionalOperationWorkspace } from './workspace-context'

const EMPTY_ID_SET: ReadonlySet<string> = new Set()
// Stable stand-ins while the queries load, so the memos below don't recompute each render.
const NO_ASSIGNMENTS: RouterOutputs['poiAssignment']['listActive'] = []
const NO_ROUTES: RouterOutputs['poiAssignment']['listRoutes'] = []

export function OperationMap({
	operationId,
	organizationId,
	assets,
	statuses,
	assetTypes,
	poiTypes,
	zoneTypes,
	selectedAssetIds,
	onToggleSelect,
	onAddToSelection,
	centeredAssetId,
	canManage,
	operationClosed,
	isReadOnlyViewer,
	drawModeActive,
	onDrawModeChange,
	drawZoneTypeId,
	onDrawZoneTypeIdChange,
	perimeter,
	drawPerimeterActive,
	onDrawPerimeterModeChange,
	debugPositionsAssetId,
	initialCenter,
	initialZoom,
	onViewStateChange,
	onDeletePoi,
	onAssignPoi,
	onEditPoi,
	onEditAsset,
	onDeleteAsset,
	onDeleteAssets,
	onDeleteZone,
	onAssignPoiToAsset,
	onAssignPoiToSelection,
	onClearSelection,
	hoveredAssetId,
	filteredOutAssetIds = EMPTY_ID_SET,
	onHoverAsset,
	myMessageIdentity,
	onOpenMessageThread,
	replay,
	replayTab,
	onMapBoundsChange,
	locateTarget,
	routingLayer,
	bottomInset,
}: OperationMapProps) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const replayActive = replay != null
	const mapRef = useRef<MapRef>(null)
	// The div the canvas fills, watched by watchMapContainerResize (sizing race).
	const mapContainerRef = useRef<HTMLDivElement>(null)
	const [mapLoaded, setMapLoaded] = useState(false)
	// `viewportVersion` bumps on every camera settle so the screen-space collision
	// grouping (Moyens ∪ POI) re-projects at the new zoom. Every colliding pile is permanently
	// fanned out (decision 2): no "which pile is expanded" state to keep coherent.
	const [viewportVersion, setViewportVersion] = useState(0)
	// The compass bearing, from 'rotate' only: 'move' fires far more often and would
	// re-render every marker. Feeds AssetMarkerView's screen-relative rotation (decision 4).
	const [cameraBearing, setCameraBearing] = useState(0)
	const handleRotate = useCallback((event: ViewStateChangeEvent) => {
		setCameraBearing(event.viewState.bearing)
	}, [])
	// The hovered POI raises its label priority, as `hoveredAssetId` does
	// for Moyens. Local only: a POI has no panel to sync hover with.
	const [hoveredPoiId, setHoveredPoiId] = useState<string | null>(null)
	// Right-click on a Moyen outside the selection opens its own menu; on one inside it, the
	// grouped menu, acting on the whole selection (see the marker's onContextMenu).
	// "Opening one closes the others" is the hook's own rule.
	const contextMenus = useMapContextMenus()
	const {
		menus,
		openPoiMenu,
		openAssetMenu,
		openGroupMenu,
		openZoneMenu,
		openMapMenu,
		closePoiMenu,
		closeAssetMenu,
		closeGroupMenu,
		closeZoneMenu,
		closeMapMenu,
		closeAssetMenus,
	} = contextMenus
	// The polygon just closed by terra-draw (handleMapLoad's 'finish' listener), waiting on the
	// creation dialog before any mutation; canceling the dialog clears it, no zone.create.
	const [pendingZoneGeometry, setPendingZoneGeometry] = useState<ZoneGeometry | null>(null)
	// Which Zone (by its own db id, reused directly as the terra-draw feature id —
	// see the edit-session effect below) is currently loaded into terra-draw's
	// select mode for vertex dragging. Excluded from the static
	// buildActiveZonesGeoJSON's result render while set, so it isn't drawn twice.
	const [editingZoneId, setEditingZoneId] = useState<string | null>(null)
	// Read once at mount: once acknowledged, the notice stays dismissed in this browser.
	const [routeNoticeAcknowledged, setRouteNoticeAcknowledged] = useState(() =>
		isRouteSuggestionNoticeAcknowledged(window.localStorage),
	)
	// The map may show « Rues » instead of the chosen style.
	const workspace = useOptionalOperationWorkspace()
	const phone = usePhoneMap() // The phone's controls and gestures
	const displayPreferences = useLayoutMapDisplayPreferences(phone)
	const shownStyleId = useBasemapFallback(displayPreferences.mapStyleId)
	// « Voir la fiche »: not on a public link nor in the Rejeu. Closed, Observateur aside.
	const openAssetSheet = useOpenAssetSheet(operationId)
	const closedToMe = isReadOnlyViewer && workspace?.operation?.status === 'CLOSED'
	const sheetOpenable = !!workspace && !replayActive && !closedToMe
	// The Calques' state (catalog, checked, opacity), shared by their popover and the map's layers.
	const mapReferenceLayers = useMapReferenceLayers({
		operationId,
		overrides: workspace?.layerWorkspace.visibilityOverrides,
		opacityById: workspace?.layerWorkspace.sourceOpacity,
	})
	const { data: initial } = useQuery(trpc.position.listCurrent.queryOptions({ operationId }))

	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: activePoiAssignments = NO_ASSIGNMENTS } = useQuery(
		trpc.poiAssignment.listActive.queryOptions({ operationId }),
	)
	const { data: zones } = useQuery(trpc.zone.list.queryOptions({ operationId }))
	useFrameImportBatch({
		mapRef,
		pois,
		zones,
		frameImportBatchId: workspace?.frameImportBatchId ?? null,
		onFramed: () => workspace?.setFrameImportBatchId(null),
	})
	// §5.4 — latest route per active POI Assignment; polled, invalidated by recalculateRoute.
	const { data: poiAssignmentRoutes = NO_ROUTES } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }),
	)
	// Every fil visible to this caller, for the bubble a field message opens.
	// Same query and input as the Messages panel (`kind: 'mine'`): one shared cache entry.
	const { data: allMessages } = useQuery(
		trpc.message.list.queryOptions({ operationId, kind: 'mine' }),
	)

	// The map's own writes, the invalidations the realtime events reuse, the two marker drags.
	const {
		invalidatePois,
		invalidateZones,
		invalidateMessages,
		setManualPosition,
		updatePoi,
		createPoi,
		createAsset,
		setZoneStatus,
		updateZoneGeometry,
		assignPoi,
		placeAndDispatch,
		assetDrag,
		poiDrag,
	} = useOperationMapMutations({ operationId, mapRef, onEditPoi })
	const positions = useLivePositions({
		...{ operationId, initial, invalidatePois, invalidateZones, invalidateMessages },
	})

	// assignSelectionToPoi (existing POI, right-clicked or picked from a dialog) and
	// placeAndDispatchAt (blank-map "Aller ici", which poses a temporary POI
	// first) — see the hook's own file for the shared rationale.
	const { assignSelectionToPoi, placeAndDispatchAt } = usePoiDispatchActions({
		operationId,
		poiTypes,
		trpc,
		queryClient,
		assignPoiMutateAsync: assignPoi.mutateAsync,
		placeAndDispatchMutateAsync: placeAndDispatch.mutateAsync,
		onClearSelection,
	})

	// See map-draw-sessions.ts.
	const { zoneSessionOpen, drawSessionOpen, calqueFocus, flat } = mapDrawSessions({
		...{ layerWorkspace: workspace?.layerWorkspace, drawModeActive, editingZoneId },
		drawPerimeterActive,
	})

	// The POI panel's own bounds, read straight off the live
	// MapLibre instance (`getBounds()`, not derived from `initialCenter`/`initialZoom`
	// — those lag one render behind a live pan/zoom). In memory only: see
	// workspace-context.tsx's own comment on why these never reach the URL.
	const reportMapBounds = useCallback(() => {
		const map = mapRef.current
		if (map) onMapBoundsChange(readMapView(map))
	}, [onMapBoundsChange])

	// See use-map-move-end.ts.
	const bumpViewport = useCallback(() => setViewportVersion((v) => v + 1), [])
	const { handleMoveEnd, handleWheel } = useMapMoveEnd({
		...{ operationId, onSettle: bumpViewport, onViewStateChange, reportMapBounds },
	})
	// « Mesurer »: see map-measure/.
	const measure = useOperationMapMeasure({
		...{ operationId, drawSessionOpen, contextMenus, positions, assets, pois, drawFlat: flat },
		...{ onDrawModeChange, onDrawPerimeterModeChange, setEditingZoneId, mapRef },
		...{ phone, replayActive: replayActive || !!replayTab, operationClosed, isReadOnlyViewer },
		...{ statuses, assetTypes, filteredOutAssetIds, hoveredAssetId, onHoverAsset },
	})
	// 3D relief, flat while a drawing tool or « Mesurer » is open.
	const terrain = useMapTerrain({
		...{ mapRef, mapLoaded, styleId: shownStyleId },
		...{ flat: measure.mapFlat, onSettled: bumpViewport },
	})
	useTerrainDragNotice({
		containerRef: mapContainerRef,
		active: terrain.shown3d && canManage,
		onSwitchTo2d: terrain.switchTo2d,
	})

	// quick-create-at-point (blank-map menu, search bar's "Ajouter en POI") and the
	// search bar's bindings, in their own hooks: each needs only a handful of these locals.
	const { createAssetAt, createPoiAt, createPlaceAsPoi } = useMapQuickCreate({
		operationId,
		organizationId,
		statuses,
		assetTypes,
		poiTypes,
		createAsset,
		createPoi,
		setManualPositionMutate: setManualPosition.mutate,
		onEditAsset,
	})

	const { searchMoyens, getMapFocus, flyToLocation } = useMapSearchBindings({
		assets,
		positions,
		mapRef,
	})

	const zoneTypeById = useMemo(
		() => new Map(zoneTypes.map((zoneType) => [zoneType.id, zoneType])),
		[zoneTypes],
	)
	// See use-import-batch-map-filter.ts's own comment.
	const { mapVisiblePois, mapVisibleZones } = useImportBatchMapFilter({
		pois,
		zones,
		hiddenBatchIds: workspace?.importBatches.hiddenBatchIds ?? EMPTY_ID_SET,
	})
	const zoneById = useMemo(
		() => new Map(mapVisibleZones.map((zone) => [zone.id, zone])),
		[mapVisibleZones],
	)
	// A `levée` Zone disappears from the map entirely this pass (no distinct
	// rendering for it yet), so only `actif` Zones
	// ever reach the GeoJSON source, which also means only those are ever
	// clickable for the context menu below.
	const activeZonesGeoJSON = useMemo(
		() => buildActiveZonesGeoJSON(mapVisibleZones, zoneTypeById, editingZoneId),
		[mapVisibleZones, zoneTypeById, editingZoneId],
	)

	const statusById = useMemo(
		() => new Map(statuses.map((status) => [status.id, status])),
		[statuses],
	)

	const assetColorsMap = useMemo(() => {
		const map = new Map<string, string>()
		for (const asset of assets) {
			const status = statusById.get(asset.statusId)
			map.set(asset.id, status?.color ?? '#f97316')
		}
		return map
	}, [assets, statusById])

	const { trailAssetId, setTrailAssetId, trailLineGeoJSON, ...debugPositions } = useMapTrails({
		operationId,
		selectedAssetIds,
		hoveredAssetId,
		activePoiAssignments,
		replay,
		trailWindowMinutes: displayPreferences.trailWindowMinutes,
		trailSmoothingStepMinutes: displayPreferences.trailSmoothingStepMinutes,
		assetColorsMap,
		debugPositionsAssetId,
	})

	// Clicking empty map background clears the selection and the trail: marker
	// DOM elements sit outside the canvas, so a marker click never reaches it. Skipped while a
	// drawing tool is open: terra-draw listens on the canvas too. While
	// « Mesurer » is open, the click adds a point instead.
	const clearSelectionOnMapClick = useCallback(() => {
		if (drawSessionOpen) return
		onClearSelection()
		setTrailAssetId(null)
	}, [drawSessionOpen, onClearSelection, setTrailAssetId])

	// First framing, « Voir sur la carte », resize: see use-map-camera.ts.
	const { locatePulseId, zoomToGroupExtent } = useMapCamera({
		mapRef,
		mapContainerRef,
		mapLoaded,
		operationId,
		initialCenter,
		initial,
		pois,
		perimeter,
		centeredAssetId,
		positions,
	})

	const basemapAttributions = useBasemapAttributions({ mapRef, mapLoaded })

	// See use-perimeter-editing.ts.
	const { perimeterSuggestion, updatePerimeter } = usePerimeterEditing({
		operationId,
		initial,
		pois,
		onDrawPerimeterModeChange,
	})

	const {
		terraDrawRef,
		modeUndoRef,
		handleMapLoad,
		hoistTerraDrawLayers,
		confirmZoneEdit,
		cancelZoneEdit,
		useSuggestionForPerimeter,
		savePerimeter,
		perimeterDrawn,
	} = useZoneDrawing({
		mapRef,
		mapLoaded,
		onMapLoaded: () => setMapLoaded(true),
		drawModeActive,
		onDrawModeChange,
		onZoneDrawn: setPendingZoneGeometry,
		editingZoneId,
		setEditingZoneId,
		zoneById,
		updateZoneGeometry,
		drawPerimeterActive,
		perimeter,
		perimeterSuggestion,
		updatePerimeter,
		operationId,
	})

	useMapCanvasMenu({
		...{ mapRef, mapLoaded, zoneById, canManage, drawSessionOpen, shown3d: terrain.shown3d },
		...{ selectedAssetIds, placeAndDispatchAt, openZoneMenu, openMapMenu },
	})

	const assetById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets])
	const assetTypeById = useMemo(
		() => new Map(assetTypes.map((assetType) => [assetType.id, assetType])),
		[assetTypes],
	)
	const poiById = useMemo(
		() => new Map(mapVisiblePois.map((poi) => [poi.id, poi])),
		[mapVisiblePois],
	)

	// §5.4 — the itinéraires of the active Dépêches; see use-route-lines.ts.
	const { routeLinesGeoJSON, computingAssignments } = useRouteLines({
		hidden: !!routingLayer,
		routes: poiAssignmentRoutes,
		activePoiAssignments,
		...{ assetById, statusById, selectedAssetIds, hoveredAssetId, positions },
	})
	const replayPositions = useMemo(
		() => buildReplayPositions(replay, operationId),
		[replay, operationId],
	)
	// Crew (User↔Asset) active at T, per Moyen, for the replay click popup below.
	const replayCrewByAssetId = useMemo(() => buildReplayCrewByAssetId(replay), [replay])

	// `positions` only grows: a deleted Asset's row lingers there (see useMarkerLayout).
	const markerPositions = replayActive ? replayPositions : positions
	// Marker badges, grouped-point alarm signal, dashed line of a Dépêche without route.
	const overlays = useMoyenMapOverlays({
		operationId,
		canManage,
		assets,
		statusById,
		positions,
		replay: replayActive,
		poiById,
		assignments: routingLayer ? [] : activePoiAssignments,
		routes: poiAssignmentRoutes,
		selectedAssetIds,
		hoveredAssetId,
	})
	const { markers, markerById, poiPositionById, markerClusters, ...placements } = useMarkerLayout({
		mapRef,
		mapLoaded,
		viewportVersion,
		markerPositions,
		assetById,
		pois: mapVisiblePois,
		showAssetLabels: displayPreferences.showAssetLabels,
		showPoiLabels: displayPreferences.showPoiLabels,
		hoveredAssetId,
		hoveredPoiId,
		selectedAssetIds,
		...{ assetPadById: overlays.assetPadById, measure: measure.markers },
		...{ shown3d: terrain.shown3d, alarmedAssetIds: overlays.alarmedAssetIds },
	})

	// The one bubble a field message opens, above its Moyen or docked below.
	const messageBubble = useMessageMapBubble(
		{ allMessages, replayActive, mapRef, viewportVersion, assets },
		{ markerClusters, markerById, poiPositionById, assetPadById: overlays.assetPadById },
	)

	const poiTypeById = useMemo(
		() => new Map(poiTypes.map((poiType) => [poiType.id, poiType])),
		[poiTypes],
	)
	// What the Position estimée and the Forme need to fade with their Moyen.
	const focusLayerProps = {
		...{ replayActive, positions, selectedAssetIds, hoveredAssetId, filteredOutAssetIds },
		...{ assetColors: assetColorsMap, dimmed: calqueFocus, onToggleSelect, onHoverAsset },
		alarmedAssetIds: overlays.alarmedAssetIds,
	}

	// Report the viewport bounds once the map has mounted, before any
	// camera move: the POI panel opened straight would otherwise wait for a first pan.
	useEffect(() => {
		if (!mapLoaded) return
		reportMapBounds()
	}, [mapLoaded, reportMapBounds])

	useLocateTarget({ mapRef, locateTarget, pois, zones })
	useMapBottomInset(mapRef, mapLoaded, bottomInset) // Under the panel on a phone
	usePhoneMapGestures(mapContainerRef, phone, mapRef, !!measure.pick) // Long press, POI tap

	// See use-cancel-drag-on-click.ts.
	useCancelDragOnClick(assetDrag)
	useCancelDragOnClick(poiDrag)

	// Outside click and Escape close the menus, drags and drawing sessions: see use-map-dismiss.ts.
	useMapDismiss({
		...{ contextMenus, assetDrag, poiDrag, drawModeActive, editingZoneId, setEditingZoneId },
		...{ drawPerimeterActive, onDrawPerimeterModeChange },
	})

	// Keep the terra-draw handles on top when a POI route appears/updates
	// mid-draw (react-map-gl re-adds its route layer above them then). Placed after
	// routeLinesGeoJSON's definition so its identity can drive the re-hoist.
	// biome-ignore lint/correctness/useExhaustiveDependencies: routeLinesGeoJSON is the intended trigger.
	useEffect(() => {
		if (!zoneSessionOpen) return
		hoistTerraDrawLayers()
	}, [drawModeActive, editingZoneId, drawPerimeterActive, routeLinesGeoJSON, hoistTerraDrawLayers])

	return (
		<div ref={mapContainerRef} className="operation-map relative h-full w-full">
			<MapLibreMap
				ref={mapRef}
				mapStyle={MAP_STYLES[shownStyleId]}
				initialViewState={initialMapViewState(initialCenter, initialZoom)}
				onLoad={handleMapLoad}
				{...pointPickMapProps(workspace?.mapPointPick, measure.mapClick(clearSelectionOnMapClick))}
				onMoveEnd={handleMoveEnd}
				onWheel={handleWheel}
				onRotate={handleRotate}
				// Replaced by our own bottom-left overlay below, basemap and
				// active Calques combined (map-attribution.ts says why not the native control).
				attributionControl={false}
				boxZoom={false}
			>
				<MapCompass phone={phone} terrain={terrain} />
				{/* Every reference layer goes under the Zones, so
				under every operational data layer and the Calque settings veil. */}
				<MapReferenceLayers operationId={operationId} layers={mapReferenceLayers.activeLayers} />
				<MapSourceLayers
					activeZonesGeoJSON={activeZonesGeoJSON}
					routeLinesGeoJSON={routeLinesGeoJSON}
					trailLineGeoJSON={trailLineGeoJSON}
					debugPositionsGeoJSON={debugPositions.debugPositionsGeoJSON}
				/>
				<ReplayGhostLayer replay={replay} assetColorsMap={assetColorsMap} />
				<DispatchStraightLinesLayer data={overlays.straightLinesGeoJSON} />
				<PositionEstimateLayer
					{...focusLayerProps}
					operationId={operationId}
					assets={assets}
					assetTypeById={assetTypeById}
					statusById={statusById}
					cameraBearing={cameraBearing}
					assignments={activePoiAssignments}
					routes={poiAssignmentRoutes}
				/>
				<CrewShapeLayer {...focusLayerProps} />
				<MapAssetTripLayer />
				<MapLayerObjects operationId={operationId} />
				{routingLayer}
				<MapMeasureLayer measure={measure} />
				<MapEntityLayers
					routeLinesGeoJSON={routeLinesGeoJSON}
					poiById={poiById}
					onAssignPoi={onAssignPoi}
					markerClusters={markerClusters}
					markerById={markerById}
					poiPositionById={poiPositionById}
					assetById={assetById}
					statusById={statusById}
					assetTypeById={assetTypeById}
					poiTypeById={poiTypeById}
					selectedAssetIds={selectedAssetIds}
					hoveredAssetId={hoveredAssetId}
					filteredOutAssetIds={filteredOutAssetIds}
					hoveredPoiId={hoveredPoiId}
					setHoveredPoiId={setHoveredPoiId}
					badgesByAsset={overlays.badgesByAsset}
					alarmedAssetIds={overlays.alarmedAssetIds}
					locatePulseId={locatePulseId}
					{...{ canManage, operationClosed }}
					assetDrag={assetDrag}
					poiDrag={poiDrag}
					onHoverAsset={onHoverAsset}
					onToggleSelect={onToggleSelect}
					openAssetMenu={openAssetMenu}
					openGroupMenu={openGroupMenu}
					openPoiMenu={openPoiMenu}
					closePoiMenu={closePoiMenu}
					closeAssetMenus={closeAssetMenus}
					assignSelectionToPoi={assignSelectionToPoi}
					showAssetLabels={displayPreferences.showAssetLabels}
					showPoiLabels={displayPreferences.showPoiLabels}
					replayActive={replayActive}
					cameraBearing={cameraBearing}
					{...placements}
					markers={markers}
					replayCrewByAssetId={replayCrewByAssetId}
					onZoomToGroupExtent={zoomToGroupExtent}
					dimmed={calqueFocus}
					shown3d={terrain.shown3d}
					measure={measure.markers}
				/>
				{messageBubble.anchored}
				<LocatedPointMarker target={locateTarget} />
			</MapLibreMap>

			{/* Fond + calques actifs, replacing maplibre-gl's own control. */}
			<MapAttributionLine
				segments={buildAttributionSegments(
					basemapAttributions,
					mapReferenceLayers.activeLayers.map((layer) => layer.attribution),
				)}
			/>
			{messageBubble.dock}
			<MapPointPickBanner pick={workspace?.mapPointPick} />

			{/* Unified map search, hidden in the read-only Rejeu (live included). */}
			{!replay && !replayTab && (
				<OperationMapSearch
					{...{ phone, operationId, moyens: searchMoyens, pois: pois ?? [], getFocus: getMapFocus }}
					besideMeasure={measure.available}
					canAddPoi={canManage && poiTypes.length > 0}
					onFlyTo={flyToLocation}
					onSelectMoyen={onToggleSelect}
					onSelectPoi={onEditPoi}
					onAddPlaceAsPoi={createPlaceAsPoi}
				/>
			)}

			<MapBoxSelect
				mapRef={mapRef}
				mapLoaded={mapLoaded}
				enabled={!drawSessionOpen && !!onAddToSelection}
				candidates={markers.filter((marker) => !filteredOutAssetIds.has(marker.assetId))}
				onSelect={onAddToSelection}
			/>
			<MapControls
				{...{ phone, mapRef, bottomInset, operationId, measure }}
				settings={{ ...displayPreferences, terrain }}
			/>
			<MapMeasureControls measure={measure} />

			<MapOverlayNotices
				debugPositionsAssetId={debugPositionsAssetId}
				debugPositionsLines={debugPositions.debugPositionsLines}
				routeSuggestionCount={routeLinesGeoJSON.features.length}
				routeNoticeAcknowledged={routeNoticeAcknowledged}
				setRouteNoticeAcknowledged={setRouteNoticeAcknowledged}
				computingAssignments={computingAssignments}
				assetById={assetById}
				{...{ selectedAssetIds, onClearSelection, measure: measure.entries }}
				onSendToPoi={canManage && !isReadOnlyViewer ? onAssignPoiToSelection : null}
			/>

			<MapContextMenusPanel
				menus={menus}
				mapRef={mapRef}
				{...{ canManage, operationClosed, isReadOnlyViewer }}
				selectedAssetIds={selectedAssetIds}
				assetById={assetById}
				trailAssetId={trailAssetId}
				onSetTrailAssetId={setTrailAssetId}
				myMessageIdentity={myMessageIdentity}
				organizationId={organizationId}
				statuses={statuses}
				assetTypes={assetTypes}
				poiTypes={poiTypes}
				closePoiMenu={closePoiMenu}
				closeAssetMenu={closeAssetMenu}
				closeGroupMenu={closeGroupMenu}
				closeZoneMenu={closeZoneMenu}
				closeMapMenu={closeMapMenu}
				onEditPoi={onEditPoi}
				onDeletePoi={onDeletePoi}
				onAssignPoi={onAssignPoi}
				assignSelectionToPoi={assignSelectionToPoi}
				placeAndDispatchAt={placeAndDispatchAt}
				onEditAsset={onEditAsset}
				onDeleteAsset={onDeleteAsset}
				onDeleteAssets={onDeleteAssets}
				onAssignPoiToAsset={onAssignPoiToAsset}
				onAssignPoiToSelection={onAssignPoiToSelection}
				onOpenMessageThread={onOpenMessageThread}
				onOpenAssetSheet={sheetOpenable ? openAssetSheet : undefined}
				onDeleteZone={onDeleteZone}
				setEditingZoneId={setEditingZoneId}
				updatePoi={updatePoi}
				setZoneStatus={setZoneStatus}
				createAssetAt={createAssetAt}
				createPoiAt={createPoiAt}
				{...{ shown3d: terrain.shown3d, measure: measure.entries }}
				onSwitchTo2d={terrain.switchTo2d}
			/>

			<MapLayerDrawing
				draw={{ terraDrawRef, mapRef }}
				modeUndoRef={modeUndoRef}
				mapLoaded={mapLoaded}
				hoistTerraDrawLayers={hoistTerraDrawLayers}
				operationId={operationId}
				zoneSessionOpen={zoneSessionOpen}
			/>

			<MapDrawingOverlays
				draw={{ terraDrawRef, mapRef }}
				{...{ editingZoneId, confirmZoneEdit, cancelZoneEdit }}
				drawPerimeterActive={drawPerimeterActive}
				perimeterDrawn={perimeterDrawn}
				perimeterSuggestion={perimeterSuggestion}
				useSuggestionForPerimeter={useSuggestionForPerimeter}
				savePerimeter={savePerimeter}
				updatePerimeterPending={updatePerimeter.isPending}
				onDrawPerimeterModeChange={onDrawPerimeterModeChange}
				assetDrag={assetDrag}
				poiDrag={poiDrag}
				operationId={operationId}
				drawZoneTypeId={drawZoneTypeId}
				zoneTypeById={zoneTypeById}
				pendingZoneGeometry={pendingZoneGeometry}
				setPendingZoneGeometry={setPendingZoneGeometry}
				onDrawZoneTypeIdChange={onDrawZoneTypeIdChange}
			/>
		</div>
	)
}
