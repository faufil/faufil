import { MapPin, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { MapContextMenu, MapContextMenuItem } from './map-context-menu'
import { usePhoneMap } from './phone/use-phone-map'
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
	children?: ReactNode // « Mesurer depuis ici », « Voir qui est le plus proche »
}

// The right-click menu on the map's background (map-context-menus-panel.tsx).
export function MapBackgroundMenu(props: MapBackgroundMenuProps) {
	const { menu, canDispatchHere, canCreateAssetHere, canCreatePoiHere, shown3d, children } = props
	const { onSwitchTo2d, selectedAssetIds, placeAndDispatchAt, createAssetAt, createPoiAt } = props
	const { t } = useTranslation()
	const phone = usePhoneMap() // On a phone, the two « Créer » rows have their icon, as the measure rows
	const create = phone ? 'flex items-center gap-4' : undefined
	const act = (action: () => void) => () => {
		props.onClose()
		action()
	}
	const placesSomething = canDispatchHere || canCreateAssetHere || canCreatePoiHere || !!children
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
				<MapContextMenuItem
					className={create}
					onClick={act(() => createAssetAt(menu.lat, menu.lon))}
				>
					{phone && <Truck className="size-6" />}
					{t('workspace.map.createAssetHere')}
				</MapContextMenuItem>
			)}
			{!shown3d && canCreatePoiHere && (
				<MapContextMenuItem className={create} onClick={act(() => createPoiAt(menu.lat, menu.lon))}>
					{phone && <MapPin className="size-6" />}
					{t('workspace.map.createPoiHere')}
				</MapContextMenuItem>
			)}
			{!shown3d && children}
		</MapContextMenu>
	)
}
