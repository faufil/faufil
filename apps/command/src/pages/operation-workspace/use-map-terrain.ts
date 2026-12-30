import { type RefObject, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { toast } from 'sonner'

import { basemapHillshade } from '@/lib/map-hillshade'
import type { MapStyleId } from '@/lib/map-styles'
import { TERRAIN_SOURCE_ID, type TerrainExaggeration } from '@/lib/map-terrain'
import { loadTerrainExaggeration, persistTerrainExaggeration } from '@/lib/map-terrain-preferences'
import { INSTANCE_TERRAIN_TILES_URL } from '@/lib/terrain-source'

import { useTerrainEnabled } from './use-terrain-enabled'
import { useTerrainSources } from './use-terrain-sources'
import { type LoadedMap, useTerrainCamera, useTerrainReady } from './use-terrain-view'

export interface MapTerrain {
	available: boolean // false: FAUFIL_TERRAIN_URL=off, no « 3D » button at all
	enabled: boolean
	setEnabled: (value: boolean) => void
	// « Passer en 2D », offered wherever a gesture is refused in 3D.
	switchTo2d: () => void
	exaggeration: TerrainExaggeration
	setExaggeration: (value: TerrainExaggeration) => void
	// Asked for, waiting for the relief before tilting. A second click cancels.
	loading: boolean
	// The map is in 3D right now: asked for, relief ready, no tool open. No gesture that
	// records a place is allowed then: aiming at a point on a slope lands hundreds of metres off.
	shown3d: boolean
}

export const TERRAIN_UNAVAILABLE_TOAST_ID = 'terrain-unavailable'

// The relief moves markers on screen once its tiles arrive: one more layout pass.
function useTerrainSettled(
	map: () => LoadedMap | undefined,
	enabled: boolean,
	onSettled: () => void,
) {
	useEffect(() => {
		const instance = map()
		if (!instance || !enabled) return
		let pending = false
		const settle = () => {
			pending = false
			onSettled()
		}
		const handleSourceData = (event: { sourceId?: string; isSourceLoaded?: boolean }) => {
			if (event.sourceId !== TERRAIN_SOURCE_ID || !event.isSourceLoaded || pending) return
			pending = true
			instance.once('idle', settle)
		}
		instance.on('sourcedata', handleSourceData)
		return () => {
			instance.off('sourcedata', handleSourceData)
			instance.off('idle', settle)
		}
	}, [map, enabled, onSettled])
}

export function useMapTerrain({
	mapRef,
	mapLoaded,
	styleId,
	flat,
	onSettled,
	tilesUrl = INSTANCE_TERRAIN_TILES_URL,
}: {
	mapRef: RefObject<MapRef | null>
	mapLoaded: boolean
	styleId: MapStyleId
	flat: boolean
	onSettled: () => void
	tilesUrl?: string | null // the instance's setting, `null` for `off`; tests pass their own
}): MapTerrain {
	const { t } = useTranslation()
	const { available, enabled, setEnabled, switchTo2d, fallBackTo2d } = useTerrainEnabled(tilesUrl)
	const [exaggeration, setExaggerationState] = useState(() =>
		loadTerrainExaggeration(window.localStorage),
	)
	const map = useCallback(
		() => (mapLoaded ? mapRef.current?.getMap() : undefined),
		[mapLoaded, mapRef],
	)
	const handleUnavailable = useCallback(() => {
		fallBackTo2d()
		toast(t('workspace.map.terrain.unavailable'), { id: TERRAIN_UNAVAILABLE_TOAST_ID })
	}, [fallBackTo2d, t])
	const ready = useTerrainReady(map, enabled, flat, handleUnavailable)
	// The mesh is on while waiting too: its tiles are what the wait is for.
	const relief = enabled && !flat
	const shown3d = relief && ready
	const hillshade = basemapHillshade(styleId)
	const tiles = tilesUrl ?? ''
	useTerrainSources(map, { tilesUrl: tiles, enabled, relief, hillshade, exaggeration })
	useTerrainCamera(map, enabled, shown3d)
	useTerrainSettled(map, enabled, onSettled)

	const setExaggeration = useCallback((value: TerrainExaggeration) => {
		setExaggerationState(value)
		persistTerrainExaggeration(window.localStorage, value)
	}, [])
	const loading = enabled && !ready
	return {
		available,
		enabled,
		setEnabled,
		switchTo2d,
		exaggeration,
		setExaggeration,
		loading,
		shown3d,
	}
}
