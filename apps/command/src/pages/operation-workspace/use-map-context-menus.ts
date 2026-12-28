import { useCallback, useState } from 'react'

import type { PoiRow } from './dialogs'
import type { AssetRow } from './operation-map-types'
import type { ZoneRow } from './zone-dialogs'

// The map's five right-click context menus (POI/Asset/group-of-Assets/
// Zone/blank-map), pulled out of `OperationMap` so "opening one closes the
// others" is one hook's own rule instead of being repeated across five setters.

export interface PoiContextMenuState {
	poi: PoiRow
	x: number
	y: number
}

export interface AssetContextMenuState {
	asset: AssetRow
	x: number
	y: number
}

export interface GroupContextMenuState {
	x: number
	y: number
}

export interface ZoneContextMenuState {
	zone: ZoneRow
	x: number
	y: number
}

// Right-click on empty map background (no Asset/POI/Zone under the cursor) — offers
// to create a new Moyen or POI right at that spot.
export interface MapContextMenuState {
	lat: number
	lon: number
	x: number
	y: number
}

export interface MapContextMenus {
	poi: PoiContextMenuState | null
	asset: AssetContextMenuState | null
	group: GroupContextMenuState | null
	zone: ZoneContextMenuState | null
	map: MapContextMenuState | null
}

export function useMapContextMenus() {
	const [poi, setPoi] = useState<PoiContextMenuState | null>(null)
	const [asset, setAsset] = useState<AssetContextMenuState | null>(null)
	const [group, setGroup] = useState<GroupContextMenuState | null>(null)
	const [zone, setZone] = useState<ZoneContextMenuState | null>(null)
	const [map, setMap] = useState<MapContextMenuState | null>(null)

	const closePoiMenu = useCallback(() => setPoi(null), [])
	const closeAssetMenu = useCallback(() => setAsset(null), [])
	const closeGroupMenu = useCallback(() => setGroup(null), [])
	const closeZoneMenu = useCallback(() => setZone(null), [])
	const closeMapMenu = useCallback(() => setMap(null), [])
	// The Asset menu and the group-of-Assets menu are dismissed together: they
	// share the "select something else" gesture and the marker-click call site.
	const closeAssetMenus = useCallback(() => {
		setAsset(null)
		setGroup(null)
	}, [])
	const closeAll = useCallback(() => {
		setPoi(null)
		setAsset(null)
		setGroup(null)
		setZone(null)
		setMap(null)
	}, [])

	const openPoiMenu = useCallback((state: PoiContextMenuState) => {
		setAsset(null)
		setGroup(null)
		setPoi(state)
		setMap(null)
	}, [])
	const openAssetMenu = useCallback((state: AssetContextMenuState) => {
		setPoi(null)
		setAsset(state)
		setMap(null)
	}, [])
	const openGroupMenu = useCallback((state: GroupContextMenuState) => {
		setPoi(null)
		setAsset(null)
		setGroup(state)
		setMap(null)
	}, [])
	const openZoneMenu = useCallback((state: ZoneContextMenuState) => {
		setPoi(null)
		setAsset(null)
		setGroup(null)
		setMap(null)
		setZone(state)
	}, [])
	const openMapMenu = useCallback((state: MapContextMenuState) => {
		setPoi(null)
		setAsset(null)
		setGroup(null)
		setZone(null)
		setMap(state)
	}, [])

	const menus: MapContextMenus = { poi, asset, group, zone, map }

	return {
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
		closeAll,
	}
}
