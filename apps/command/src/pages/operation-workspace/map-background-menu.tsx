import { useTranslation } from 'react-i18next'

import { MapContextMenu, MapContextMenuItem } from './map-context-menu'
import type { MapContextMenuState } from './use-map-context-menus'

export interface MapBackgroundMenuProps {
	menu: MapContextMenuState
	// « Aller ici »: a live selection and a POI Type to pose it with.
	canDispatchHere: boolean
	canCreateAssetHere: boolean
	canCreatePoiHere: boolean
	// In 3D a click lands far from the point aimed at on a slope: every entry
	// that places something here gives way to one that lays the map flat.
	shown3d: boolean
	onSwitchTo2d: () => void
	selectedAssetIds: ReadonlySet<string>
	placeAndDispatchAt: (lat: number, lon: number, assetIds: string[]) => void
	createAssetAt: (lat: number, lon: number) => void
	createPoiAt: (lat: number, lon: number) => void
	onClose: () => void
}

// The right-click menu on the map's background (map-context-menus-panel.tsx).
export function MapBackgroundMenu({
	menu,
	canDispatchHere,
	canCreateAssetHere,
	canCreatePoiHere,
	shown3d,
	onSwitchTo2d,
	selectedAssetIds,
	placeAndDispatchAt,
	createAssetAt,
	createPoiAt,
	onClose,
}: MapBackgroundMenuProps) {
	const { t } = useTranslation()
	const act = (action: () => void) => () => {
		onClose()
		action()
	}
	const placesSomething = canDispatchHere || canCreateAssetHere || canCreatePoiHere
	return (
		<MapContextMenu testId="map-context-menu" x={menu.x} y={menu.y}>
			{shown3d && placesSomething && (
				<MapContextMenuItem onClick={act(onSwitchTo2d)}>
					{t('workspace.map.terrain.switchTo2dToAdd')}
				</MapContextMenuItem>
			)}
			{/* The intent and wording of the POI menu's own
			"Aller ici": pose a temporary POI right here and
			dispatch every selected Moyen to it, in one gesture. */}
			{!shown3d && canDispatchHere && (
				<MapContextMenuItem
					onClick={act(() => placeAndDispatchAt(menu.lat, menu.lon, [...selectedAssetIds]))}
				>
					{t('workspace.poi.goHere')}
				</MapContextMenuItem>
			)}
			{!shown3d && canCreateAssetHere && (
				<MapContextMenuItem onClick={act(() => createAssetAt(menu.lat, menu.lon))}>
					{t('workspace.map.createAssetHere')}
				</MapContextMenuItem>
			)}
			{!shown3d && canCreatePoiHere && (
				<MapContextMenuItem onClick={act(() => createPoiAt(menu.lat, menu.lon))}>
					{t('workspace.map.createPoiHere')}
				</MapContextMenuItem>
			)}
		</MapContextMenu>
	)
}
