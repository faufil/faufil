import { Navigation } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Popup } from 'react-map-gl/maplibre'

import type { AssetTypeRow, PoiTypeRow } from '@/components/type-dialogs'
import type { BillboardPlacement } from '@/lib/asset-billboard-layout'
import type { LabelPlacement } from '@/lib/asset-label-layout'
import type { AssetMarkerBadges } from '@/lib/asset-marker-badges'
import { SPIDERFY_CIRCLE_MAX, clusterKey, computeSpiderfyOffsets } from '@/lib/asset-spiderfy'
import { lonLatLookup, resolveClusterMembers } from '@/lib/marker-location'
import { type MarkerRefKind, markerRefKey, parseMarkerRefKey } from '@/lib/marker-ref-key'
import type { buildRouteLinesGeoJSON } from '@/lib/operation-map-geometry'
import { computeRouteMidpoint, formatDistanceMeters } from '@/lib/route-visualization'
import { formatEta } from '@faufil/i18n'

import { AssetBillboardView } from './asset-billboard-view'
import { AssetMarkerView } from './asset-marker-view'
import type { PoiRow } from './dialogs'
import { PlainMarker } from './map-marker'
import { MapMarkerContexts, type MarkerMeasure } from './map-measure/map-marker-contexts'
import { MarkerClusterPointView } from './marker-cluster-point-view'
import type { AssetRow, AssetStatusRow, LivePosition } from './operation-map-types'
import { PoiMarkerView } from './poi-marker-view'
import { type BoundingBox, groupBoundingBox } from './poi-panel-filter'
import type {
	AssetContextMenuState,
	GroupContextMenuState,
	PoiContextMenuState,
} from './use-map-context-menus'
import type { PendingDrag } from './use-pending-drag'

type RouteLinesGeoJSON = ReturnType<typeof buildRouteLinesGeoJSON>
type MarkerCluster = { ids: string[]; anchor: { x: number; y: number }; separationPx: number }
type SpiderfyPlacement = { anchor: { lat: number; lon: number }; offset: [number, number] }

export interface MapEntityLayersProps {
	routeLinesGeoJSON: RouteLinesGeoJSON
	poiById: Map<string, PoiRow>
	onAssignPoi: (poi: PoiRow) => void

	markerClusters: MarkerCluster[]
	markerById: Map<string, LivePosition>
	poiPositionById: Map<string, PoiRow & { lat: number; lon: number }>
	assetById: Map<string, AssetRow>
	statusById: Map<string, AssetStatusRow>
	assetTypeById: Map<string, AssetTypeRow>
	poiTypeById: Map<string, PoiTypeRow>
	selectedAssetIds: Set<string>
	hoveredAssetId: string | null | undefined
	// Moyens the Coordination filter rules out: faded, never hidden.
	filteredOutAssetIds: ReadonlySet<string>
	hoveredPoiId: string | null
	setHoveredPoiId: (poiId: string | null) => void
	// Each Moyen's map badges, and the Moyens with an open Alerte (group signal).
	badgesByAsset: ReadonlyMap<string, AssetMarkerBadges>
	alarmedAssetIds: ReadonlySet<string>
	locatePulseId: string | null
	canManage: boolean
	operationClosed?: boolean // A closed Operation refuses manual positions.
	shown3d?: boolean // In 3D markers can't be dragged (map-marker.tsx).
	billboardPlacements?: ReadonlyMap<string, BillboardPlacement> // By asset id
	assetDrag: {
		pending: PendingDrag | null
		handleDragEnd: (id: string, lat: number, lon: number) => void
	}
	poiDrag: {
		pending: PendingDrag | null
		handleDragEnd: (id: string, lat: number, lon: number) => void
	}
	onHoverAsset: ((assetId: string | null) => void) | undefined
	onToggleSelect: (assetId: string) => void
	openAssetMenu: (state: AssetContextMenuState) => void
	openGroupMenu: (state: GroupContextMenuState) => void
	openPoiMenu: (state: PoiContextMenuState) => void
	closePoiMenu: () => void
	closeAssetMenus: () => void
	assignSelectionToPoi: (poiId: string, assetIds: string[]) => void
	showAssetLabels: boolean
	showPoiLabels: boolean
	replayActive: boolean
	cameraBearing: number
	markerLabelPlacements: Map<string, LabelPlacement>

	markers: LivePosition[]
	replayCrewByAssetId: Record<string, { userId: string; userName: string }[]>
	// A click on a group-as-point zooms to its extent (camera = operation-map).
	onZoomToGroupExtent: (bounds: BoundingBox) => void
	// A Calque is being set or drawn: markers fade, except a Moyen in Alerte.
	dimmed?: boolean
	measure?: MarkerMeasure // « Mesurer » takes the clicks, adds the times
}

export function MapEntityLayers({
	routeLinesGeoJSON,
	poiById,
	onAssignPoi,
	markerClusters,
	markerById,
	poiPositionById,
	assetById,
	statusById,
	assetTypeById,
	poiTypeById,
	selectedAssetIds,
	hoveredAssetId,
	filteredOutAssetIds,
	hoveredPoiId,
	setHoveredPoiId,
	badgesByAsset,
	alarmedAssetIds,
	locatePulseId,
	canManage,
	operationClosed = false,
	shown3d = false,
	billboardPlacements,
	assetDrag,
	poiDrag,
	onHoverAsset,
	onToggleSelect,
	openAssetMenu,
	openGroupMenu,
	openPoiMenu,
	closePoiMenu,
	closeAssetMenus,
	assignSelectionToPoi,
	showAssetLabels,
	showPoiLabels,
	replayActive,
	cameraBearing,
	markerLabelPlacements,
	markers,
	replayCrewByAssetId,
	onZoomToGroupExtent,
	dimmed = false,
	measure,
}: MapEntityLayersProps) {
	const { t, i18n } = useTranslation()

	const renderAssetMarker = (position: LivePosition, spiderfy?: SpiderfyPlacement) => {
		const id = position.assetId
		const asset = assetById.get(id)
		const hasAnyFocus = selectedAssetIds.size > 0 || hoveredAssetId != null
		const isFocused = selectedAssetIds.has(id) || hoveredAssetId === id
		const calqueDim = dimmed && !alarmedAssetIds.has(id)
		const attenuated = (hasAnyFocus && !isFocused) || filteredOutAssetIds.has(id)
		const props = {
			position,
			asset,
			status: asset ? statusById.get(asset.statusId) : undefined,
			assetType: asset ? assetTypeById.get(asset.assetTypeId) : undefined,
			selected: selectedAssetIds.has(id),
			badges: badgesByAsset.get(id),
			isPulsing: locatePulseId === id,
			alarmed: alarmedAssetIds.has(id),
			canManage: canManage && !operationClosed,
			pendingPosition: assetDrag.pending?.id === id ? assetDrag.pending : undefined,
			attenuated: attenuated || calqueDim,
			hovered: hoveredAssetId === id,
			onHover: onHoverAsset,
			...{ onToggleSelect, onOpenAssetMenu: openAssetMenu, onOpenGroupMenu: openGroupMenu },
			...{ onClosePoiMenu: closePoiMenu, showLabel: showAssetLabels, replay: replayActive },
		}
		// In 3D a Moyen is a panel at its exact position, never fanned out.
		if (shown3d)
			return <AssetBillboardView key={id} {...props} placement={billboardPlacements?.get(id)} />
		return (
			<AssetMarkerView
				key={markerRefKey('asset', id)}
				{...props}
				onDragEnd={assetDrag.handleDragEnd}
				spiderfyAnchor={spiderfy?.anchor}
				spiderfyOffset={spiderfy?.offset}
				cameraBearing={cameraBearing}
				labelPlacement={markerLabelPlacements.get(markerRefKey('asset', id))}
			/>
		)
	}
	// One POI marker: same collision/fan-out/label pipeline as the Asset one.
	const renderPoiMarker = (
		poi: PoiRow & { lat: number; lon: number },
		spiderfy?: SpiderfyPlacement,
	) => (
		<PoiMarkerView
			key={markerRefKey('poi', poi.id)}
			poi={poi}
			poiType={poiTypeById.get(poi.poiTypeId)}
			canManage={canManage}
			pendingPosition={poiDrag.pending?.id === poi.id ? poiDrag.pending : undefined}
			onDragEnd={poiDrag.handleDragEnd}
			onOpenPoiMenu={openPoiMenu}
			onCloseAssetMenus={closeAssetMenus}
			selectedAssetIds={selectedAssetIds}
			assignSelectionToPoi={assignSelectionToPoi}
			showLabel={showPoiLabels}
			hovered={hoveredPoiId === poi.id}
			onHover={setHoveredPoiId}
			spiderfyAnchor={spiderfy?.anchor}
			spiderfyOffset={spiderfy?.offset}
			labelPlacement={markerLabelPlacements.get(markerRefKey('poi', poi.id))}
			dimmed={dimmed}
		/>
	)
	const lonLatOf = lonLatLookup(markerById, poiPositionById)
	const renderMember = (ref: { kind: MarkerRefKind; id: string }, spiderfy?: SpiderfyPlacement) => {
		if (ref.kind === 'asset') {
			const position = markerById.get(ref.id)
			return position ? renderAssetMarker(position, spiderfy) : null
		}
		const poi = poiPositionById.get(ref.id)
		return poi ? renderPoiMarker(poi, spiderfy) : null
	}

	return (
		<MapMarkerContexts shown3d={shown3d} measure={measure}>
			{routeLinesGeoJSON.features.map((feature) => {
				const { durationSeconds, distanceMeters, poiId, targetAssetId, color, isFocused } =
					feature.properties
				// A route ends at a POI or a target Asset; bail only if it resolves to neither.
				if (durationSeconds == null || distanceMeters == null || (!poiId && !targetAssetId)) {
					return null
				}
				if (feature.geometry?.type !== 'LineString') return null
				if (!isFocused) return null // §3.3.C — badges only on hover or selection

				const coords = (
					feature.geometry as { type: 'LineString'; coordinates: Array<[number, number]> }
				).coordinates
				const midpoint = computeRouteMidpoint(coords)
				if (!midpoint) return null
				const targetPoi = poiId ? poiById.get(poiId) : undefined
				return (
					<PlainMarker
						key={`route-eta-${feature.id}`}
						longitude={midpoint[0]}
						latitude={midpoint[1]}
						onClick={(e) => {
							e.originalEvent.stopPropagation()
							if (targetPoi) onAssignPoi(targetPoi)
						}}
					>
						<button
							type="button"
							data-testid="route-eta-badge"
							className="flex items-center gap-1.5 rounded-full border border-white/40 bg-background/95 px-2.5 py-1 text-xs font-semibold text-foreground shadow-lg backdrop-blur transition-transform hover:scale-105 active:scale-95"
							style={{ borderColor: color }}
							title={
								targetAssetId
									? t('workspace.poi.manageMobileDestination')
									: t('workspace.poi.manageDestination')
							}
						>
							{targetAssetId && <Navigation className="size-3 shrink-0" />}
							<span>⏱️ {formatEta(t, durationSeconds)}</span>
							<span className="text-muted-foreground">
								({formatDistanceMeters(distanceMeters, i18n.language)})
							</span>
						</button>
					</PlainMarker>
				)
			})}
			{markerClusters.map((cluster) => {
				// Lone marker — exact position, no offset, no leader line.
				if (cluster.ids.length === 1) {
					return renderMember(parseMarkerRefKey(cluster.ids[0]))
				}

				const key = clusterKey(cluster.ids)
				const memberRefs = cluster.ids.map(parseMarkerRefKey)
				// Anchor = the members' centroid, so the fan is even and each leader line hits a marker.
				const { resolved, anchor } = resolveClusterMembers(cluster, lonLatOf)
				if (!anchor) return null

				// Past SPIDERFY_CIRCLE_MAX, one counted point (`memberRefs`, not `resolved`).
				if (memberRefs.length > SPIDERFY_CIRCLE_MAX) {
					const alarm = memberRefs.some(
						(ref) => ref.kind === 'asset' && alarmedAssetIds.has(ref.id),
					)
					return (
						<MarkerClusterPointView
							key={key}
							anchor={anchor}
							count={resolved.length}
							alarm={alarm}
							dimmed={dimmed && !alarm}
							onZoom={() => onZoomToGroupExtent(groupBoundingBox(resolved))}
						/>
					)
				}

				// Permanent fan-out: leader lines under the offset members.
				const offsets = computeSpiderfyOffsets(resolved.length, cluster.separationPx)
				return (
					<Fragment key={key}>
						<PlainMarker longitude={anchor.lon} latitude={anchor.lat}>
							{/* Zero-size SVG centred on the anchor; legs drawn into its overflow. */}
							<svg
								width={0}
								height={0}
								aria-hidden="true"
								style={{ overflow: 'visible', pointerEvents: 'none' }}
							>
								{offsets.map((offset, index) => (
									<line
										key={markerRefKey(resolved[index].ref.kind, resolved[index].ref.id)}
										x1={0}
										y1={0}
										x2={offset.dx}
										y2={offset.dy}
										stroke="var(--muted-foreground)"
										strokeWidth={1.5}
									/>
								))}
							</svg>
						</PlainMarker>
						{resolved.map((entry, index) =>
							renderMember(entry.ref, {
								anchor,
								offset: [offsets[index].dx, offsets[index].dy],
							}),
						)}
					</Fragment>
				)
			})}
			{/* Replay: a selected Moyen shows its crew at instant T; click again closes. */}
			{replayActive &&
				markers
					.filter((position) => selectedAssetIds.has(position.assetId))
					.map((position) => {
						const asset = assetById.get(position.assetId)
						const crew = replayCrewByAssetId[position.assetId] ?? []
						return (
							<Popup
								key={`replay-crew-${position.assetId}`}
								longitude={position.lon}
								latitude={position.lat}
								anchor="bottom"
								offset={28}
								closeButton={false}
								closeOnClick={false}
								onClose={() => onToggleSelect(position.assetId)}
							>
								<div className="min-w-32">
									<div className="font-semibold text-foreground">{asset?.name}</div>
									<div className="mt-1 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
										{t('workspace.timeTravel.crew')}
									</div>
									{crew.length === 0 ? (
										<div className="text-xs text-muted-foreground">
											{t('workspace.timeTravel.noCrew')}
										</div>
									) : (
										<ul className="text-sm text-foreground">
											{crew.map((member) => (
												<li key={member.userId}>{member.userName}</li>
											))}
										</ul>
									)}
								</div>
							</Popup>
						)
					})}
		</MapMarkerContexts>
	)
}
