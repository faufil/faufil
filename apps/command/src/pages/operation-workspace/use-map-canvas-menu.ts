import type { MapLayerMouseEvent } from 'maplibre-gl'
import { type RefObject, useEffect } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { MapContextMenuState, ZoneContextMenuState } from './use-map-context-menus'

type ZoneRow = ZoneContextMenuState['zone']

// Right-click anywhere on the map canvas — Marker DOM elements sit outside
// maplibre-gl's own canvas (see AssetMarkerView/PoiMarkerView's own onContextMenu,
// which stopPropagation their React event before it could reach here), so this
// only ever fires for a Zone (queried by hand — no DOM node exists for a
// Source/Layer render to hang an event on) or genuinely blank map background.
// A single handler for both, rather than two separate listeners, so the blank-map
// case is exactly "queried a Zone here and found none" instead of a second
// independent judgment of what's under the cursor.
export function useMapCanvasMenu({
	mapRef,
	mapLoaded,
	zoneById,
	canManage,
	drawSessionOpen,
	shown3d,
	selectedAssetIds,
	placeAndDispatchAt,
	openZoneMenu,
	openMapMenu,
}: {
	mapRef: RefObject<MapRef | null>
	mapLoaded: boolean
	zoneById: ReadonlyMap<string, ZoneRow>
	canManage: boolean
	drawSessionOpen: boolean
	// In 3D nothing is placed from a click: the menu opens instead, with « Passer en 2D ».
	shown3d: boolean
	selectedAssetIds: ReadonlySet<string>
	placeAndDispatchAt: (lat: number, lon: number, assetIds: string[]) => void
	openZoneMenu: (state: ZoneContextMenuState) => void
	openMapMenu: (state: MapContextMenuState) => void
}) {
	useEffect(() => {
		const map = mapRef.current?.getMap()
		if (!mapLoaded || !map) return
		const handleMapContextMenu = (event: MapLayerMouseEvent) => {
			const zoneFeature = map.queryRenderedFeatures(event.point, {
				layers: ['zones-fill-layer'],
			})[0]
			const zoneId = zoneFeature?.properties?.zoneId as string | undefined
			const zone = zoneId ? zoneById.get(zoneId) : undefined
			if (zone) {
				event.preventDefault()
				openZoneMenu({ zone, x: event.originalEvent.clientX, y: event.originalEvent.clientY })
				return
			}
			// Blank background — only worth intercepting the native context menu for
			// a user who can actually act on the create options (same gate as the
			// menu's own buttons), and not mid-draw/mid-vertex-edit, where terra-draw
			// owns the canvas's interactions.
			if (!canManage || drawSessionOpen) return
			// Alt (not Ctrl: on macOS, Ctrl+left-click *is* the native
			// secondary click, so the browser's own contextmenu event would then carry
			// ctrlKey: true, indistinguishable from an actual Ctrl+right-click) + right-click
			// with a live selection dispatches immediately, no menu: pose a temporary POI
			// here and send every selected Moyen to it. A POI under the cursor never reaches
			// this handler at all (PoiMarkerView's own onContextMenu stopPropagation's it
			// first, see that component), so by construction this is always the "no POI
			// here" branch — sélection vide falls through to the ordinary menu below.
			if (event.originalEvent.altKey && selectedAssetIds.size > 0 && !shown3d) {
				event.preventDefault()
				placeAndDispatchAt(event.lngLat.lat, event.lngLat.lng, [...selectedAssetIds])
				return
			}
			event.preventDefault()
			openMapMenu({
				lat: event.lngLat.lat,
				lon: event.lngLat.lng,
				x: event.originalEvent.clientX,
				y: event.originalEvent.clientY,
			})
		}
		map.on('contextmenu', handleMapContextMenu)
		return () => {
			map.off('contextmenu', handleMapContextMenu)
		}
	}, [
		mapRef,
		mapLoaded,
		zoneById,
		canManage,
		drawSessionOpen,
		shown3d,
		selectedAssetIds,
		placeAndDispatchAt,
		openZoneMenu,
		openMapMenu,
	])
}
