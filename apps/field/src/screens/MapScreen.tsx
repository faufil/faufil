import { buildZoneFeatureCollection } from '@faufil/domain'
import {
	Camera,
	type CameraRef,
	type GeoJSONSourceRef,
	type MapRef,
} from '@maplibre/maplibre-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'

import { DestinationCard } from '../components/DestinationCard'
import { ScreenTouchRoot } from '../components/HelpTip'
import type { MapSos } from '../components/MapSos'
import { RestoredCacheNotice } from '../components/RestoredCacheNotice'
import { TargetAssetDestinationCard } from '../components/TargetAssetDestination'
import { useCameraFollowGesture } from '../hooks/useCameraFollowGesture'
import { useCloseStaleSheets } from '../hooks/useCloseStaleSheets'
import { useDestinationProgress } from '../hooks/useDestinationProgress'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useForegroundValue } from '../hooks/useForegroundValue'
import { useLargeText } from '../hooks/useLargeText'
import { useLiaisonState } from '../hooks/useLiaison'
import { useMapDisplay } from '../hooks/useMapDisplay'
import { useMapPressHandlers } from '../hooks/useMapPressHandlers'
import { useMapSearch } from '../hooks/useMapSearchController'
import { useMapSheets } from '../hooks/useMapSheets'
import { usePoiCreationSubmission } from '../hooks/usePoiCreationSubmission'
import { useSafeAreaTopInset } from '../hooks/useSafeAreaTopInset'
import { useSelfMarkerAnimation } from '../hooks/useSelfMarkerAnimation'
import { useSelfMarkerSource } from '../hooks/useSelfMarkerSource'
import { useTargetAssetDestination } from '../hooks/useTargetAssetDestination'
import { resolveDestinationEyebrow } from '../lib/destination-status'
import { resolveLocatingStatus } from '../lib/locating-status'
import type { LocationReading } from '../lib/location/types'
import { MAP_EDGE_PX, mapControlsTop } from '../lib/map-chrome-layout'
import {
	buildAccuracyCircleGeoJSON,
	buildMapMarkerFeatureCollection,
	resolveArrivalZoneCircle,
} from '../lib/map-screen-geometry'
import { reconcilePendingPois } from '../lib/pending-poi'
import { type AimedPosition, openAddSheet } from '../lib/poi-creation-flow'
import { draftMarker, isAiming } from '../lib/poi-draft-marker'
import { advanceToastQueue } from '../lib/toast-queue'
import { describeTrip } from '../lib/trip-status'
import { BasemapMap } from './MapScreen.Basemap'
import { MapScreenMarkerLayers } from './MapScreen.MarkerLayers'
import { MapScreenMessagePlace, useMessagePlaceTarget } from './MapScreen.MessagePlace'
import { useOfflineZoneMode } from './MapScreen.OfflineZone'
import { MapScreenOverlays } from './MapScreen.Overlays'
import { MapScreenPoiCreation, usePoiAim } from './MapScreen.PoiCreation'
import { useMapPointPick } from './MapScreen.PointPick'
import { MapScreenRouteLayers } from './MapScreen.RouteLayers'
import { MapScreenSearchPlaceLayer } from './MapScreen.SearchPlaceLayer'
import { MapScreenSelfMarkerLayers } from './MapScreen.SelfMarkerLayers'
import { MapScreenSheets } from './MapScreen.Sheets'
import { MapScreenTopChrome } from './MapScreen.TopChrome'
import { useMapTour } from './MapScreen.Tour'
import { MapScreenZoneLayers } from './MapScreen.ZoneLayers'
import { useMapScreenData } from './MapScreen.data'
import { useCameraFraming, useMyRoute, useNavigationMode } from './MapScreen.navigation'
import { usePoiDeletion } from './MapScreen.poi-delete'
import { selectMapSelection } from './MapScreen.selection'
import { useMapScreenStyles } from './MapScreen.styles'
import { currentTripId, firstCard } from './MapScreen.trip'

// Navigation mode tilts the camera into a slight "3D" perspective, top-down elsewhere.
// First-pass angle, tunable after real-world testing; 0 restores the flat view on leaving.
const NAVIGATION_PITCH = 50

// heading-up rotation snapped to each bearing. CameraStop animates every field at once,
// so this also smooths follow and locate jumps (accepted). ~100 ms, never read as latency.
const CAMERA_TRANSITION_DURATION_MS = 100

interface Props {
	operationId: string
	lastReading: LocationReading | null
	// This user's Moyen is paused (`unavailable`): the self-position overlay says
	// "not transmitted" instead of a "locating" spinner waiting for a fix that won't come.
	isPaused: boolean
	// "localiser sur la carte" from the roster: recenters the camera only.
	// MainTabs owns it (it survives a tab switch) and clears it on Map-tab blur.
	locatedAsset: { id: string; name: string; crewUserIds: string[] } | null
	// The same for « Localiser » from the « Moi » tab (a POI, or the Moyen to join).
	locatedPoi: { id: string; lat: number; lon: number } | null
	// Owned by MainTabs so every write-queuing screen shares one drain
	// loop; the POI-create flow here is the only direct user of `enqueue`/`cancel`/`dismiss`.
	outbox: FieldOutboxApi
	soloSlot?: React.ReactNode
	sos?: MapSos // The SOS in the map's top row, owned by MainTabs
}

// The screen wires the map's hooks together; each concern lives in its own
// MapScreen.*.ts(x) file or hook, so this body stays a list of calls.
export function MapScreen({
	operationId,
	lastReading: liveReading,
	isPaused,
	locatedAsset,
	locatedPoi,
	outbox,
	soloSlot,
	sos,
}: Props) {
	// Frozen in the background; MainTabs' own hooks keep the live reading.
	const lastReading = useForegroundValue(liveReading)
	const styles = useMapScreenStyles()
	const { t } = useTranslation()
	const safeTop = useSafeAreaTopInset()
	const largeText = useLargeText()
	const place = useMessagePlaceTarget(locatedPoi) // A place touched in Messages
	const [cardsHeight, setCardsHeight] = useState(0)
	const data = useMapScreenData(operationId)
	const { operation, moyens, poisWithCoords, poiTypeById, myDestination, myCurrentAssignment } =
		data
	const targetTrip = useTargetAssetDestination(operationId, lastReading)
	const tripId = currentTripId(myDestination, targetTrip)
	// "centrer sur ma position" flies imperatively: the declarative `center` only
	// moves when its value changes, so re-centering on an unchanged reading would no-op.
	const cameraRef = useRef<CameraRef>(null)
	// Imperative handle on the marker GeoJSONSource, only to resolve a tapped cluster's
	// expansion zoom (getClusterExpansionZoom, see handleMarkerPress/expandCluster below).
	const markerSourceRef = useRef<GeoJSONSourceRef>(null)
	// The map's live centre under the reticle: read once, when a type is chosen, then frozen
	// in the flow state, so panning afterwards never drags the point being created.
	const aimedCenterRef = useRef<AimedPosition>({ lat: 0, lon: 0 })
	// The POI goes under the reticle, which the map turns into coordinates.
	const mapRef = useRef<MapRef>(null)
	const controlsTop = mapControlsTop(safeTop, cardsHeight)
	// Camera auto-follow and the manual pan that turns it off.
	const {
		cameraFollowEnabled,
		setCameraFollowEnabled,
		onManualRecenter,
		handleRegionIsChanging,
		handleRegionDidChange,
		scaleBar,
		viewport,
	} = useCameraFollowGesture({ locatedAsset, locatedPoi: place.shownPoi, aimedCenterRef })
	function handleCenterOnMe() {
		if (!lastReading) return
		cameraRef.current?.flyTo({ center: [lastReading.lon, lastReading.lat], zoom: 15 })
		onManualRecenter()
	}

	// Declared above `useCameraFraming`, which takes it as an input (NAVIGATION_ZOOM).
	const { navigationMode, setNavigationMode, resume } = useNavigationMode(tripId)
	const { cameraStop, hasEverHadResolvableFraming } = useCameraFraming({
		data,
		locatedAsset,
		locatedPoi: place.shownPoi,
		lastReading,
		navigationMode,
		cameraFollowEnabled,
	})

	// The sheet/selection registry: picked POI/Asset/Zone, each sheet's visibility, the
	// POI creation flow, edit/delete targets, pending POIs and the toast queue (useMapSheets).
	const sheets = useMapSheets()
	const {
		selectedPoiId,
		setSelectedPoiId,
		sheetVisible,
		setSheetVisible,
		setSelectedAssetId,
		assetSheetVisible,
		setAssetSheetVisible,
		setSelectedZoneId,
		zoneSheetVisible,
		setZoneSheetVisible,
		poiFlow,
		setPoiFlow,
		setCreatedPoiId,
		setEditingPoiId,
		pendingPois,
		setPendingPois,
		toasts,
		setToasts,
	} = sheets
	// in-Operation Liaison verdict, same call as ChangeAssetSheet's `useLiaisonState(true)`.
	const offline = useLiaisonState(true).status === 'lost'
	const poiDeletion = usePoiDeletion({
		poiQueryKey: data.poiQueryKey,
		offline,
		deletingPoiId: sheets.deletingPoiId,
		setDeletingPoiId: sheets.setDeletingPoiId,
	})
	// `poi.create` and its provisional-marker/toast/outbox wiring (usePoiCreationSubmission).
	const { createPoiIsPending, submitPoiCreation, handleToastAction } = usePoiCreationSubmission({
		operationId,
		outbox,
		setPendingPois,
		setToasts,
		setPoiFlow,
	})

	// Display preferences, the offline map and the « Affichage » sheet.
	const {
		routeNoticeDismissed,
		onDismissRouteNotice: handleDismissRouteNotice,
		showMoyenLabels,
		showPoiLabels,
		basemapProps,
		labelInk,
		onOpenSheet: handleOpenMapDisplay,
		sheet: mapDisplaySheet,
		zone: zoneDisplay,
	} = useMapDisplay({
		operationId,
		operationName: operation?.name ?? '',
		perimeter: operation?.perimeter ?? null,
		...{ offline, setToasts },
	})

	const selection = selectMapSelection(data, sheets)
	const { selectedPoi } = selection

	// The map search's state and what each choice does (see useMapSearch).
	const { search, searchPlace } = useMapSearch({
		operationId,
		ownAssetId: myCurrentAssignment?.assetId,
		moyens,
		poisWithCoords,
		poiTypeById,
		lastReading,
		offline,
		canCreatePoi: data.canCreatePoi,
		cameraRef,
		cameraFollowEnabled,
		setCameraFollowEnabled,
		setSelectedPoiId,
		setSheetVisible,
		setSelectedAssetId,
		setAssetSheetVisible,
		flowPoiTypes: data.flowPoiTypes,
		setPoiFlow,
	})
	const { routeTraceGeoJSON, isMyRouteComputing, nextManeuver, deviation } = useMyRoute({
		...{ routes: data.poiAssignmentRoutes, myDestinationId: tripId, lastReading },
		...{ navigationMode, offline }, // Off the route without network
	})
	// `lastReading.accuracy` as a ground-radius polygon around the self marker, not a
	// pixel `circle-radius`, so it stays accurate across zoom levels (see circle-geojson.ts).
	const accuracyCircleGeoJSON = useMemo(
		() => buildAccuracyCircleGeoJSON(lastReading),
		[lastReading],
	)

	// The destination card's figures, the same ones the « Moi » tab shows.
	// Tapping the card reuses the *existing* selectedPoiId/sheetVisible state above: the
	// same single code path a POI-marker tap goes through, not a second one.
	const {
		poiType: myDestinationPoiType,
		distanceMeters: myDestinationDistanceMeters,
		distanceLabel: myDestinationDistanceLabel,
		etaLabel: myDestinationEtaLabel,
	} = useDestinationProgress({
		...{ operationId, destination: myDestination, lastReading, offRoute: deviation !== null },
	})
	// The auto-arrival zone around the destination POI (a ground-radius circle),
	// shown once near enough and hidden after arrival.
	const { show: showArrivalZoneCircle, geoJSON: arrivalZoneCircleGeoJSON } = useMemo(
		() =>
			resolveArrivalZoneCircle({
				myDestination,
				hasDestinationPoiType: myDestinationPoiType !== undefined,
				distanceMeters: myDestinationDistanceMeters,
			}),
		[myDestination, myDestinationPoiType, myDestinationDistanceMeters],
	)

	// The combined Moyen+POI SymbolLayer's own GeoJSON. Memoized: its inputs
	// change only on a 15s poll or a live realtime invalidation, never per-animation-frame
	// — but MapScreen itself re-renders at up to ~60 Hz, so without this memo the whole
	// (operation-sized) collection was rebuilt and re-uploaded to MapLibre on every frame.
	// The dispatch pulse is NOT an input here: it animates purely via the pulse layer's
	// paint constants (see `markerPulsePhase` in the layers below). Label collision is
	// handled natively (`textOptional`, `symbolSortKey` — see marker-feature.ts).
	const draft = useMemo(() => draftMarker(poiFlow), [poiFlow])
	const poiAim = usePoiAim({ mapRef, aimedCenterRef, visibleTop: controlsTop })
	const pick = useMapPointPick({ ...poiAim, lastReading }) // « Choisir sur la carte »
	// « Voir la zone », the Pack's limit offline: layers, sheet, camera.
	const zone = useOfflineZoneMode({
		...{ ...zoneDisplay, cameraRef, mapRef, safeTop, position: lastReading, viewport },
		...{ cameraFollowEnabled, setCameraFollowEnabled, mapArea: poiAim.mapArea, navigationMode },
	})
	const markerGeoJSON = useMemo(
		() =>
			buildMapMarkerFeatureCollection({
				moyens,
				// The caller's own assigned Moyen shares the exact GPS point of the
				// "Soi" marker (the heading arrow), so its Moyen icon stacks under it. Drop
				// only that marker; the "Soi" arrow stays the sole representation of one's own
				// position. Filter is local to this layer — the server query still returns the
				// own Moyen (a deliberate choice, see position.ts) so search/locate/framing keep
				// working. Null assignment → `?.assetId` is undefined → nothing filtered.
				selfAssignedMoyenAssetId: myCurrentAssignment?.assetId,
				poisWithCoords,
				poiTypeById,
				dispatchedPoiIds: data.dispatchedPoiIds,
				showMoyenLabels,
				showPoiLabels,
				// Provisional markers ride the same source and the same layers; they
				// need no native view of their own, only a lighter paint (`markerOpacity`).
				// The POI being filled in rides along, at its frozen position.
				pendingPois: draft ? [...pendingPois, draft] : pendingPois,
				// Queued creations, drawn with an explicit "not synced" mark.
				outboxEntries: outbox.entries,
			}),
		[
			moyens,
			myCurrentAssignment?.assetId,
			poisWithCoords,
			poiTypeById,
			data.dispatchedPoiIds,
			showMoyenLabels,
			showPoiLabels,
			pendingPois,
			draft,
			outbox.entries,
		],
	)

	// A provisional marker stands down only when the POI it stood in for is
	// actually in the rendered set. Driven off the query data rather than the mutation's
	// response, which is the whole point: between the two there would be a blink.
	// biome-ignore lint/correctness/useExhaustiveDependencies: setPendingPois is useMapSheets' own useState setter, stable across renders like any setState.
	useEffect(() => {
		setPendingPois((pendings) => {
			if (pendings.length === 0) return pendings
			const next = reconcilePendingPois(pendings, new Set(poisWithCoords.map((poi) => poi.id)))
			// Same array back when nothing changed, so this effect cannot loop on itself.
			return next.length === pendings.length ? pendings : next
		})
	}, [poisWithCoords])
	// Zone rendering, new to this screen (see `activeZones`/`zoneTypeById`).
	const zoneGeoJSON = useMemo(
		() => buildZoneFeatureCollection(data.activeZones, data.zoneTypeById),
		[data.activeZones, data.zoneTypeById],
	)

	// The fused heading, pulse-ring phase and GPS comet trail (three
	// independent self-marker animations) — see useSelfMarkerAnimation for
	// what drives each and why.
	const { selfHeading, markerPulsePhase, cometGeoJSON } = useSelfMarkerAnimation({
		lastReading,
		navigationMode,
	})
	// The throttled position/heading bridge into the self-marker's own
	// GeoJSONSource `data` prop (see useSelfMarkerSource for what drives it
	// and why). `bearing` also feeds the Camera's own bearing prop below.
	const { bearing, selfMarkerGeoJSON } = useSelfMarkerSource({
		lastReading,
		navigationMode,
		selfHeading,
	})

	// If a selected POI/Asset/Zone disappears from underneath its own
	// open sheet, close it (see useCloseStaleSheets for the full rationale).
	useCloseStaleSheets({
		sheetVisible,
		setSheetVisible,
		selectedPoiId,
		selectedPoi,
		assetSheetVisible,
		setAssetSheetVisible,
		selectedAssetId: sheets.selectedAssetId,
		selectedAssetMoyen: selection.selectedAssetMoyen,
		zoneSheetVisible,
		setZoneSheetVisible,
		selectedZoneId: sheets.selectedZoneId,
		selectedZone: selection.selectedZone,
	})

	const locatingStatus = resolveLocatingStatus(t, {
		assignment: data.assignmentState,
		isPaused,
		hasReading: lastReading != null,
	})

	function startNavigation() {
		setNavigationMode(true)
		setCameraFollowEnabled(true) // Re-frame on the user (at NAVIGATION_ZOOM) even after a manual pan.
	}
	function openPoiSheet(poiId: string) {
		setSelectedPoiId(poiId)
		setSheetVisible(true)
	}
	const trip = describeTrip(t, myDestination, myDestinationDistanceLabel, myDestinationEtaLabel)
	const tour = useMapTour({
		...{ operationId, lastReading, isPaused, offline, navigationMode, resume, setToasts, outbox },
		...{ poiFlow, setPoiFlow, sheetVisible, setSheetVisible, onOpenSearch: search.onOpen },
		headStatus: trip?.status ?? null,
		typeOfPoi: (id) => poiTypeById.get(data.pois?.find((poi) => poi.id === id)?.poiTypeId ?? ''),
		frame: { cameraRef, mapRef, cameraFollowEnabled, setCameraFollowEnabled, safeTop, ...poiAim },
		onOpenPoi: openPoiSheet,
		onAdvanced: startNavigation,
	})
	// The marker/Zone sources' own onPress (useMapPressHandlers); A Tournée's point.
	const { handleMarkerPress, handleZonePress } = useMapPressHandlers({
		...{ markerSourceRef, cameraRef, outbox, setToasts, setSelectedAssetId, setAssetSheetVisible },
		...{ setSelectedZoneId, setZoneSheetVisible },
		onPoiPress: (poiId) => tour.builder.onPoiPress(poiId, openPoiSheet),
	})
	const sheetFramed = zone.open || tour.sheetOpen // A sheet frames the map above it
	// The destination and the navigation, one card; the next POI once arrived.
	const navigation = navigationMode ? { maneuver: nextManeuver, deviation } : null
	const destinationCard = firstCard(
		tour.nextCard,
		myDestination && myDestinationPoiType && (
			<DestinationCard
				icon={myDestinationPoiType.icon}
				rank={tour.map.headRank}
				poiName={myDestination.poiName}
				address={poisWithCoords.find((poi) => poi.id === myDestination.poiId)?.address ?? null}
				eyebrow={resolveDestinationEyebrow(t, myDestination)}
				distanceLabel={myDestinationDistanceLabel}
				etaLabel={myDestinationEtaLabel}
				navigation={navigation}
				onOpen={() => openPoiSheet(myDestination.poiId)}
				onStartNavigation={startNavigation}
				onStopNavigation={() => setNavigationMode(false)}
			/>
		),
		// Sent to another Moyen.
		<TargetAssetDestinationCard
			trip={targetTrip}
			{...{ operationId, outbox, lastReading, navigation, canUnassign: data.canUnassign }}
			onStartNavigation={startNavigation}
			onStopNavigation={() => setNavigationMode(false)}
		/>,
	)

	return (
		<ScreenTouchRoot style={styles.root} onLayout={poiAim.onRootLayout} testID="map-screen-root">
			<View style={styles.mapContainer} onLayout={poiAim.onMapLayout} testID="map-container">
				<BasemapMap
					ref={mapRef}
					testID="map-libre-map"
					style={styles.map}
					{...basemapProps}
					onRegionIsChanging={pick.track(handleRegionIsChanging)}
					onRegionDidChange={pick.track(handleRegionDidChange)}
					// The map only rotates in Navigation mode, where MapLibre's compass would
					// crowd the navigation toggle's corner and add nothing to a heading-up map.
					compass={false}
					// The data-source credit, never under our controls: it sits
					// under « Me localiser », level with the scale bar (planche 2).
					attributionPosition={{ bottom: 4, right: MAP_EDGE_PX }}
					// The logo is a library ornament (MapLibre, BSD), not a data-source
					// credit: no license requires it, and it broke the bottom row's baseline.
					logo={false}
				>
					<Camera
						ref={cameraRef}
						// "Localiser" from AssetScreen (this screen isn't mounted yet
						// when it's pressed, so only a declarative prop can carry it across
						// the tab switch) takes priority, same as locatedMoyen already did
						// over lastReading, which in turn takes priority over the
						// operation-wide framing fallback (see useCameraFraming).
						{...cameraStop}
						bearing={bearing}
						// Tilted only while navigating; flat (top-down) otherwise.
						pitch={navigationMode ? NAVIGATION_PITCH : 0}
						duration={CAMERA_TRANSITION_DURATION_MS}
						easing="linear"
					/>
					{/* The arrival and accuracy circles, the route; The Tournée below it. */}
					<MapScreenRouteLayers
						showArrivalZoneCircle={showArrivalZoneCircle}
						arrivalZonePoiColor={myDestinationPoiType?.color}
						arrivalZoneCircleGeoJSON={arrivalZoneCircleGeoJSON}
						lastReading={lastReading}
						accuracyCircleGeoJSON={accuracyCircleGeoJSON}
						routeTraceGeoJSON={routeTraceGeoJSON}
						deviationGeoJSON={deviation?.line}
					/>
					{tour.map.layers}
					{/* Zone polygons (MapScreen.ZoneLayers.tsx), the bottom GL tier, under every marker. */}
					<MapScreenZoneLayers
						zoneGeoJSON={zoneGeoJSON}
						onZonePress={handleZonePress}
						labelInk={labelInk}
					/>
					{zone.layers}
					{/* Moyen+POI markers: after the Zones, before the self-marker, the second tier. */}
					<MapScreenMarkerLayers
						markerSourceRef={markerSourceRef}
						markerGeoJSON={tour.map.markers(markerGeoJSON)}
						onMarkerPress={handleMarkerPress}
						markerPulsePhase={markerPulsePhase}
						labelInk={labelInk}
					/>
					<MapScreenSearchPlaceLayer place={searchPlace} />
					<MapScreenSearchPlaceLayer id="message-place" place={place.marker} />
					{/* GPS comet + the self-marker's own animated icon + pulse ring
					(see MapScreen.SelfMarkerLayers.tsx). */}
					<MapScreenSelfMarkerLayers
						navigationMode={navigationMode}
						cometGeoJSON={cometGeoJSON}
						selfMarkerGeoJSON={selfMarkerGeoJSON}
						markerPulsePhase={markerPulsePhase}
					/>
				</BasemapMap>
				{/* The map's own overlay stack (see MapScreen.Overlays.tsx). */}
				<MapScreenOverlays
					locatingStatus={locatingStatus}
					showRouteNotice={routeTraceGeoJSON.features.length > 0 && !routeNoticeDismissed}
					onDismissRouteNotice={handleDismissRouteNotice}
					isMyRouteComputing={isMyRouteComputing}
					scaleBar={scaleBar}
					canCreatePoi={data.canCreatePoi}
					onOpenSearch={search.onOpen}
					onOpenMapDisplay={handleOpenMapDisplay}
					mapDisplay={mapDisplaySheet}
					reticle={pick.reticle(isAiming(poiFlow))}
					onAddPoi={() => setPoiFlow(openAddSheet())}
					showCenterOnMeFab={lastReading != null}
					onCenterOnMe={handleCenterOnMe}
					hasEverHadResolvableFraming={hasEverHadResolvableFraming}
					soloSlot={soloSlot}
					controlsTop={controlsTop}
					hideControls={sheetFramed}
					outsideZone={zone.outside}
				/>
				<MapScreenTopChrome
					safeTop={safeTop}
					operationId={operationId}
					operationName={operation?.name ?? ''}
					outboxEntries={outbox.entries}
					sos={sos}
					onCardsHeight={setCardsHeight}
					search={search}
				>
					{/* A restored, unrefreshed answer says so plainly. */}
					<RestoredCacheNotice />
					{!largeText && !sheetFramed && destinationCard}
				</MapScreenTopChrome>
				{/* At a large text size the card is a sheet at the bottom (planche 28). */}
				{largeText && !sheetFramed && destinationCard}
			</View>
			{tour.strip}
			{/* MapScreen's own sheet/modal stack (see MapScreen.Sheets.tsx). */}
			<MapScreenSheets
				sheetVisible={sheetVisible}
				operationId={operationId}
				outbox={outbox}
				poi={selection.poi}
				selfReading={lastReading}
				assignment={selection.assignment}
				selfAssign={selection.selfAssign}
				canUnassign={data.canUnassign}
				canModifySelectedPoi={selection.canModifySelectedPoi}
				onEditPoi={() => {
					if (!selectedPoi) return
					setEditingPoiId(selectedPoi.id)
					setSheetVisible(false)
				}}
				onDeletePoi={() => {
					if (!selectedPoi) return
					poiDeletion.ask(selectedPoi.id)
					setSheetVisible(false)
				}}
				currentTrip={trip}
				onNavigate={() => {
					startNavigation()
					setSheetVisible(false)
				}}
				onCloseSheet={() => setSheetVisible(false)}
				tourBuilder={tour.builder.poiSheet}
				poiCreation={
					<MapScreenPoiCreation
						poiFlow={poiFlow}
						setPoiFlow={setPoiFlow}
						poiTypes={data.flowPoiTypes}
						isPending={createPoiIsPending}
						aim={poiAim.aim}
						onSheetHeight={poiAim.onSheetHeight}
						// The marker appears now, named, at the aimed position; nothing waits on the server.
						onSubmit={submitPoiCreation}
						tour={tour.builder.poiCreation}
					/>
				}
				toasts={toasts}
				onDismissToast={() => setToasts(advanceToastQueue)}
				onToastAction={handleToastAction}
				creationOpen={poiFlow.step !== 'idle'}
				createdOrEditingPoi={selection.createdOrEditingPoi}
				poiTypes={data.poiTypes ?? []}
				onCloseCreatePoiSheet={() => {
					setCreatedPoiId(null)
					setEditingPoiId(null)
				}}
				deletingPoi={selection.deletingPoi ? { name: selection.deletingPoi.name } : null}
				deletePoiIsPending={poiDeletion.isPending}
				deletePoiFeedbackKey={poiDeletion.feedbackKey}
				onConfirmDelete={poiDeletion.confirm}
				onCancelDelete={poiDeletion.cancel}
				zoneSheetVisible={zoneSheetVisible}
				selectedZone={selection.selectedZone}
				selectedZoneType={selection.selectedZoneType}
				onCloseZoneSheet={() => setZoneSheetVisible(false)}
				assetSheetVisible={assetSheetVisible}
				selectedAssetDetail={selection.selectedAssetDetail}
				onCloseAssetSheet={() => setAssetSheetVisible(false)}
			/>
			<MapScreenMessagePlace
				request={place.request}
				{...{ lastReading, onOpenPoi: openPoiSheet }}
			/>
			{tour.sheet}
			{zone.sheet}
			{pick.sheet}
		</ScreenTouchRoot>
	)
}
