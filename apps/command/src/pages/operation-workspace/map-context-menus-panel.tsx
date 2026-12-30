import { MessageSquare } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'

import type { AssetTypeRow, PoiTypeRow } from '@/components/type-dialogs'

import type { PoiRow } from './dialogs'
import { MapBackgroundMenu } from './map-background-menu'
import { MapContextMenu, MapContextMenuItem } from './map-context-menu'
import type { MeasureEntries } from './map-measure/measure-entries'
import { MeasureMenuItems } from './map-measure/measure-menu-items'
import { MapPoiMenu } from './map-poi-menu'
import {
	type MessageIdentity,
	type ThreadTarget,
	assetThreadTarget,
	canWriteThread,
} from './messages-panel-helpers'
import type { AssetRow, AssetStatusRow } from './operation-map-types'
import type { MapContextMenus } from './use-map-context-menus'
import type { ZoneRow } from './zone-dialogs'

// The JSX half of the map's five right-click context menus (POI/Asset/group/Zone/
// blank map); the state half is `use-map-context-menus.ts`. No state of its own.
interface MapContextMenusPanelProps {
	menus: MapContextMenus
	mapRef: RefObject<MapRef | null>
	canManage: boolean
	operationClosed: boolean // A closed Operation refuses manual positions.
	// The blank-map "Créer un moyen/POI ici" items carry no
	// `canManage` gate (any signed-in role has them); an Observateur alone loses them here.
	isReadOnlyViewer: boolean
	selectedAssetIds: Set<string>
	assetById: Map<string, AssetRow>
	trailAssetId: string | null
	onSetTrailAssetId: (assetId: string | null) => void
	myMessageIdentity: MessageIdentity | null
	organizationId: string | null
	statuses: AssetStatusRow[]
	assetTypes: AssetTypeRow[]
	poiTypes: PoiTypeRow[]
	closePoiMenu: () => void
	closeAssetMenu: () => void
	closeGroupMenu: () => void
	closeZoneMenu: () => void
	closeMapMenu: () => void
	onEditPoi: (poi: PoiRow) => void
	onDeletePoi: (poi: PoiRow) => void
	onAssignPoi: (poi: PoiRow) => void
	assignSelectionToPoi: (poiId: string, assetIds: string[]) => void
	// blank-map "Aller ici": poses a temporary POI at the clicked point and
	// dispatches every selected Moyen to it in one go.
	placeAndDispatchAt: (lat: number, lon: number, assetIds: string[]) => void
	onEditAsset: (asset: AssetRow) => void
	onDeleteAsset: (asset: AssetRow) => void
	onDeleteAssets: (assetIds: string[]) => void
	onAssignPoiToAsset: (assetIds: string[]) => void
	onAssignPoiToSelection: (assetIds: string[]) => void
	onOpenMessageThread: (target: ThreadTarget) => void
	onOpenAssetSheet?: (assetId: string) => void // « Voir la fiche »; absent hides it
	onDeleteZone: (zone: ZoneRow) => void
	setEditingZoneId: (zoneId: string | null) => void
	updatePoi: { mutate: (input: { id: string; dangerous?: boolean; temporary?: boolean }) => void }
	setZoneStatus: { mutate: (input: { id: string; status: 'levé' }) => void }
	createAssetAt: (lat: number, lon: number) => void
	createPoiAt: (lat: number, lon: number) => void
	// The map is in 3D: the background menu places nothing (map-background-menu.tsx).
	shown3d: boolean
	onSwitchTo2d: () => void
	measure?: MeasureEntries // « Mesurer »'s entries; absent where the map has none
}

export function MapContextMenusPanel(props: MapContextMenusPanelProps) {
	const { menus, mapRef, canManage, operationClosed, isReadOnlyViewer, selectedAssetIds } = props
	const { assetById, trailAssetId, onSetTrailAssetId, myMessageIdentity, organizationId } = props
	const { statuses, assetTypes, poiTypes, closePoiMenu, closeAssetMenu, closeGroupMenu } = props
	const { closeZoneMenu, closeMapMenu, onEditPoi, onDeletePoi, onAssignPoi } = props
	const { assignSelectionToPoi, placeAndDispatchAt, onEditAsset, onDeleteAsset } = props
	const { onDeleteAssets, onAssignPoiToAsset, onAssignPoiToSelection, onOpenMessageThread } = props
	const { onOpenAssetSheet, onDeleteZone, setEditingZoneId, updatePoi, setZoneStatus } = props
	const { createAssetAt, createPoiAt, shown3d, onSwitchTo2d, measure } = props
	const { t } = useTranslation()
	const canCreateAsset = !operationClosed && !isReadOnlyViewer && !!organizationId

	return (
		<>
			{menus.poi && (
				<MapPoiMenu
					menu={menus.poi}
					{...{ mapRef, canManage, selectedAssetIds, poiTypes, closePoiMenu, updatePoi, measure }}
					{...{ onEditPoi, onDeletePoi, onAssignPoi, assignSelectionToPoi }}
				/>
			)}

			{menus.asset &&
				(() => {
					const assetMenu = menus.asset
					if (!assetMenu) return null
					const andClose = (act: () => void) => () => {
						act()
						closeAssetMenu()
					}
					return (
						<MapContextMenu testId="asset-context-menu" x={assetMenu.x} y={assetMenu.y}>
							{onOpenAssetSheet && (
								<MapContextMenuItem onClick={andClose(() => onOpenAssetSheet(assetMenu.asset.id))}>
									{t('workspace.assetSheet.open')}
								</MapContextMenuItem>
							)}
							{/* Read-only, no canManage gate: viewing where a Moyen has been isn't an edit. */}
							<MapContextMenuItem
								onClick={andClose(() =>
									onSetTrailAssetId(
										trailAssetId === assetMenu.asset.id ? null : assetMenu.asset.id,
									),
								)}
							>
								{trailAssetId === assetMenu.asset.id
									? t('workspace.map.hideTrail')
									: t('workspace.map.showTrail')}
							</MapContextMenuItem>
							{canManage && (
								<MapContextMenuItem onClick={andClose(() => onEditAsset(assetMenu.asset))}>
									{t('common.edit')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									onClick={andClose(() => onAssignPoiToAsset([assetMenu.asset.id]))}
								>
									{t('assets.assignPoiTitle')}
								</MapContextMenuItem>
							)}
							{canWriteThread(
								myMessageIdentity,
								assetThreadTarget(assetMenu.asset.id),
								assetMenu.asset.organizationId,
							) && (
								<MapContextMenuItem
									className="flex items-center gap-1.5"
									onClick={andClose(() =>
										onOpenMessageThread(assetThreadTarget(assetMenu.asset.id)),
									)}
								>
									<MessageSquare className="size-3.5" />
									{t('workspace.messages.action')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									destructive
									onClick={andClose(() => onDeleteAsset(assetMenu.asset))}
								>
									{t('common.delete')}
								</MapContextMenuItem>
							)}
							<MeasureMenuItems
								{...{ entries: measure, from: { kind: 'asset', id: assetMenu.asset.id } }}
								onClose={closeAssetMenu}
							/>
						</MapContextMenu>
					)
				})()}

			{menus.group &&
				(() => {
					const selectedIds = [...selectedAssetIds]
					const soleAsset = selectedIds.length === 1 ? assetById.get(selectedIds[0]) : undefined
					return (
						<MapContextMenu testId="asset-group-context-menu" x={menus.group.x} y={menus.group.y}>
							{canManage && soleAsset && (
								<MapContextMenuItem
									onClick={() => {
										onEditAsset(soleAsset)
										closeGroupMenu()
									}}
								>
									{t('common.edit')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									onClick={() => {
										onAssignPoiToSelection(selectedIds)
										closeGroupMenu()
									}}
								>
									{t('assets.assignPoiTitle')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									destructive
									onClick={() => {
										onDeleteAssets(selectedIds)
										closeGroupMenu()
									}}
								>
									{t('common.delete')}
								</MapContextMenuItem>
							)}
						</MapContextMenu>
					)
				})()}

			{menus.zone &&
				(() => {
					const zoneMenu = menus.zone
					if (!zoneMenu) return null
					return (
						<MapContextMenu testId="zone-context-menu" x={zoneMenu.x} y={zoneMenu.y}>
							{canManage && (
								<MapContextMenuItem
									onClick={() => {
										setEditingZoneId(zoneMenu.zone.id)
										closeZoneMenu()
									}}
								>
									{t('workspace.zone.editShape')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									onClick={() => {
										setZoneStatus.mutate({ id: zoneMenu.zone.id, status: 'levé' })
										closeZoneMenu()
									}}
								>
									{t('workspace.zone.raise')}
								</MapContextMenuItem>
							)}
							{canManage && (
								<MapContextMenuItem
									destructive
									onClick={() => {
										onDeleteZone(zoneMenu.zone)
										closeZoneMenu()
									}}
								>
									{t('common.delete')}
								</MapContextMenuItem>
							)}
						</MapContextMenu>
					)
				})()}

			{menus.map && (
				<MapBackgroundMenu
					menu={menus.map}
					canDispatchHere={canManage && selectedAssetIds.size > 0 && poiTypes.length > 0}
					canCreateAssetHere={canCreateAsset && statuses.length > 0 && assetTypes.length > 0}
					canCreatePoiHere={!isReadOnlyViewer && poiTypes.length > 0}
					{...{ shown3d, onSwitchTo2d, selectedAssetIds, placeAndDispatchAt }}
					{...{ createAssetAt, createPoiAt }}
					onClose={closeMapMenu}
				>
					{measure?.available && (
						<MeasureMenuItems
							{...{
								entries: measure,
								from: { kind: 'map', lat: menus.map.lat, lon: menus.map.lon },
							}}
							onClose={closeMapMenu}
						/>
					)}
				</MapBackgroundMenu>
			)}
		</>
	)
}
