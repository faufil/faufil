import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'

import type { PoiTypeRow } from '@/components/type-dialogs'

import type { PoiRow } from './dialogs'
import { MapContextMenu, MapContextMenuItem } from './map-context-menu'
import type { MeasureEntries } from './map-measure/measure-entries'
import { MeasureMenuItems } from './map-measure/measure-menu-items'
import { PoiMarkerBadge } from './poi-marker-badge'
import type { PoiContextMenuState } from './use-map-context-menus'

interface MapPoiMenuProps {
	menu: PoiContextMenuState
	mapRef: RefObject<MapRef | null>
	canManage: boolean
	selectedAssetIds: Set<string>
	poiTypes: PoiTypeRow[]
	closePoiMenu: () => void
	onEditPoi: (poi: PoiRow) => void
	onDeletePoi: (poi: PoiRow) => void
	onAssignPoi: (poi: PoiRow) => void
	assignSelectionToPoi: (poiId: string, assetIds: string[]) => void
	updatePoi: { mutate: (input: { id: string; dangerous?: boolean; temporary?: boolean }) => void }
	measure?: MeasureEntries
}

// The POI's right-click menu. On a phone it also opens when the POI is touched, headed by
// a short summary.
export function MapPoiMenu(props: MapPoiMenuProps) {
	const { menu, mapRef, canManage, selectedAssetIds, poiTypes, closePoiMenu, updatePoi } = props
	const { onEditPoi, onDeletePoi, onAssignPoi, assignSelectionToPoi } = props
	const { t } = useTranslation()
	const { poi } = menu
	const andClose = (act: () => void) => () => {
		act()
		closePoiMenu()
	}
	return (
		<MapContextMenu
			testId="poi-context-menu"
			x={menu.x}
			y={menu.y}
			summary={
				<PoiSummary poi={poi} poiType={poiTypes.find((type) => type.id === poi.poiTypeId)} />
			}
		>
			<MapContextMenuItem
				onClick={andClose(() =>
					mapRef.current?.flyTo({ center: [poi.lon ?? 0, poi.lat ?? 0], zoom: 14 }),
				)}
			>
				{t('workspace.poi.centerOnMap')}
			</MapContextMenuItem>
			{canManage && (
				<MapContextMenuItem onClick={andClose(() => onEditPoi(poi))}>
					{t('common.edit')}
				</MapContextMenuItem>
			)}
			{/* Without this, a temporary POI whose first dispatch ends simply
			evaporates; this is the only way to flip `temporary` back to false. */}
			{canManage && poi.temporary && (
				<MapContextMenuItem
					onClick={andClose(() => updatePoi.mutate({ id: poi.id, temporary: false }))}
				>
					{t('workspace.poi.keepPoi')}
				</MapContextMenuItem>
			)}
			{canManage && selectedAssetIds.size > 0 && (
				<MapContextMenuItem
					onClick={() => {
						const assetIds = [...selectedAssetIds]
						closePoiMenu()
						assignSelectionToPoi(poi.id, assetIds)
					}}
				>
					{t('workspace.poi.goHere')}
				</MapContextMenuItem>
			)}
			{canManage && (
				<MapContextMenuItem
					onClick={andClose(() => updatePoi.mutate({ id: poi.id, dangerous: !poi.dangerous }))}
				>
					{poi.dangerous ? t('workspace.poi.markSafe') : t('workspace.poi.markDangerous')}
				</MapContextMenuItem>
			)}
			{canManage && (
				<MapContextMenuItem onClick={andClose(() => onAssignPoi(poi))}>
					{t('workspace.poi.assignAsset')}
				</MapContextMenuItem>
			)}
			{canManage && (
				<MapContextMenuItem destructive onClick={andClose(() => onDeletePoi(poi))}>
					{t('common.delete')}
				</MapContextMenuItem>
			)}
			<MeasureMenuItems
				entries={props.measure}
				from={{ kind: 'poi', id: poi.id }}
				onClose={closePoiMenu}
			/>
		</MapContextMenu>
	)
}

// Its icon, its name, its Type and whether it is dangerous or temporary. Shown on a phone only.
function PoiSummary({ poi, poiType }: { poi: PoiRow; poiType: PoiTypeRow | undefined }) {
	const { t } = useTranslation()
	const tags = [
		poiType?.name,
		poi.dangerous && t('workspace.poi.dangerous'),
		poi.temporary && t('workspace.poi.temporary'),
	].filter(Boolean)
	return (
		<div data-testid="poi-menu-summary" className="flex items-center gap-3">
			<PoiMarkerBadge poi={poi} poiType={poiType} />
			<div className="min-w-0">
				<p className="truncate font-semibold">{poi.name}</p>
				{tags.length > 0 && (
					<p className="truncate text-sm text-muted-foreground">{tags.join(' · ')}</p>
				)}
			</div>
		</div>
	)
}
