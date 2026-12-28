import { memo, useCallback, useContext } from 'react'
import type { MarkerDragEvent } from 'react-map-gl/maplibre'

import type { PoiTypeRow } from '@/components/type-dialogs'
import type { LabelPlacement } from '@/lib/asset-label-layout'
import { cn } from '@/lib/utils'

import type { PoiRow } from './dialogs'
import { MapMarker, markerAccessibleName } from './map-marker'
import { MeasurePickContext, pickPoi } from './map-measure/measure-pick-context'
import { PoiMarkerBadge } from './poi-marker-badge'
import { PoiMarkerLabel } from './poi-marker-label'
import { PoiRankBadge } from './poi-rank-badge'
import { FREE_POI, useRoutingPoiMark } from './routing/routing-poi-marks'
import type { PoiContextMenuState } from './use-map-context-menus'

// Same memoized-marker precedent as AssetMarkerView (see its own doc comment): React.memo
// skips a POI marker uninvolved in whatever prop just changed elsewhere on the map.
export interface PoiMarkerViewProps {
	poi: PoiRow & { lat: number; lon: number }
	poiType: PoiTypeRow | undefined
	canManage: boolean
	pendingPosition: { lat: number; lon: number } | undefined
	onDragEnd: (poiId: string, lat: number, lon: number) => void
	onOpenPoiMenu: (state: PoiContextMenuState) => void
	onCloseAssetMenus: () => void
	// Alt+right-click hook point: with a live selection, dispatches
	// straight to this POI (same effect as the menu's own "Aller ici") instead of opening
	// the menu at all.
	selectedAssetIds: Set<string>
	assignSelectionToPoi: (poiId: string, assetIds: string[]) => void
	// "afficher les noms des POI" toggle, on by default.
	showLabel: boolean
	hovered?: boolean
	onHover?: (poiId: string | null) => void
	// In a fanned-out pile (Moyens and POI mixed), anchored at the cluster centroid
	// and shifted by a pixel `offset`, as AssetMarkerView does. Unset for a lone POI.
	// Decision 5 (drag against `offset`): see AssetMarkerViewProps' `spiderfyAnchor` comment,
	// the maplibre-gl mechanism and `handleDragEnd` below match.
	spiderfyAnchor?: { lat: number; lon: number }
	spiderfyOffset?: [number, number]
	// Déconfliction des noms (same mechanism as AssetMarkerView's own
	// `labelPlacement`) : `undefined` = aucune place libre trouvée, le nom n'est pas rendu.
	labelPlacement?: LabelPlacement
	dimmed?: boolean
}

export const PoiMarkerView = memo(function PoiMarkerView({
	poi,
	poiType,
	canManage,
	pendingPosition,
	onDragEnd,
	onOpenPoiMenu,
	onCloseAssetMenus,
	selectedAssetIds,
	assignSelectionToPoi,
	showLabel,
	hovered,
	onHover,
	spiderfyAnchor,
	spiderfyOffset,
	labelPlacement,
	dimmed,
}: PoiMarkerViewProps) {
	// Routage tab only: a numbered disc replaces the Type icon, free POI fade.
	const routingMark = useRoutingPoiMark(poi.id)
	const pick = useContext(MeasurePickContext) // « Mesurer » snaps to the POI
	const handleDragEnd = useCallback(
		(event: MarkerDragEvent) => {
			onDragEnd(poi.id, event.lngLat.lat, event.lngLat.lng)
		},
		[onDragEnd, poi.id],
	)

	const handleContextMenu = useCallback(
		(event: React.MouseEvent) => {
			event.preventDefault()
			event.stopPropagation()
			// Alt (not Ctrl, see operation-map.tsx's own contextmenu
			// handler for why) + right-click with a live selection dispatches directly to
			// this POI, exactly like the menu's own "Aller ici" — no menu opens.
			if (event.altKey && canManage && selectedAssetIds.size > 0) {
				assignSelectionToPoi(poi.id, [...selectedAssetIds])
				return
			}
			onCloseAssetMenus()
			onOpenPoiMenu({ poi, x: event.clientX, y: event.clientY })
		},
		[poi, canManage, selectedAssetIds, assignSelectionToPoi, onCloseAssetMenus, onOpenPoiMenu],
	)

	return (
		<MapMarker
			// A pending drag wins, then the spiderfy anchor, then the POI's own place (as AssetMarkerView).
			longitude={pendingPosition?.lon ?? spiderfyAnchor?.lon ?? poi.lon}
			latitude={pendingPosition?.lat ?? spiderfyAnchor?.lat ?? poi.lat}
			offset={spiderfyOffset}
			draggable={canManage}
			onDragEnd={handleDragEnd}
			onClick={pick ? (e) => pickPoi(e, pick, poi.id) : undefined}
		>
			<button
				type="button"
				data-testid="poi-marker"
				data-poi-id={poi.id}
				aria-label={markerAccessibleName(poi.name, poiType?.name)}
				// Étiquette hors flux (`absolute`) : le marqueur reste ancré sur sa position réelle.
				className={cn(
					'relative flex flex-col items-center',
					canManage ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
					(routingMark === FREE_POI || dimmed) && 'opacity-40',
				)}
				onContextMenu={handleContextMenu}
				onMouseEnter={() => onHover?.(poi.id)}
				onMouseLeave={() => onHover?.(null)}
			>
				{routingMark && routingMark !== FREE_POI ? (
					<PoiRankBadge poi={poi} mark={routingMark} />
				) : (
					<PoiMarkerBadge poi={poi} poiType={poiType} />
				)}
				{(showLabel || hovered) && labelPlacement && (
					<PoiMarkerLabel name={poi.name} placement={labelPlacement} />
				)}
			</button>
		</MapMarker>
	)
})
