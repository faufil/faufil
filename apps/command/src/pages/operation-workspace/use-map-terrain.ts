import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { MapStyleId } from '@/lib/map-styles'
import {
	TERRAIN_PITCH,
	TERRAIN_SOURCE_ID,
	type TerrainExaggeration,
	type TerrainState,
	basemapTakesHillshade,
	loadTerrainExaggeration,
	persistTerrainExaggeration,
	syncTerrain,
} from '@/lib/map-terrain'
import { INSTANCE_TERRAIN_TILES_URL } from '@/lib/terrain-source'

import { useTerrainEnabled } from './use-terrain-enabled'

export interface MapTerrain {
	available: boolean // false: NAVIS_TERRAIN_URL=off, no « 3D » box at all
	enabled: boolean
	setEnabled: (value: boolean) => void
	// « Passer en 2D », offered wherever a gesture is refused in 3D.
	switchTo2d: () => void
	exaggeration: TerrainExaggeration
	setExaggeration: (value: TerrainExaggeration) => void
	// The map is in 3D right now: box ticked and no tool open. No gesture that records a
	// place is allowed then: aiming at a point on a slope lands hundreds of metres off.
	shown3d: boolean
}

// Keeps the terrain in step with the box and, while `flat` (a tool that records a place is
// open), lays the map flat and gives its 3D view back when the tool closes.
function useTerrainSources(
	map: () => ReturnType<MapRef['getMap']> | undefined,
	state: TerrainState,
) {
	const stateRef = useRef(state)
	stateRef.current = state
	const { tilesUrl, enabled, relief, hillshade, exaggeration } = state
	// biome-ignore lint/correctness/useExhaustiveDependencies: each part of the state re-syncs.
	useEffect(() => {
		const instance = map()
		if (!instance) return
		const sync = () => {
			try {
				syncTerrain(instance, stateRef.current)
			} catch {
				// A new basemap still parsing: its own `styledata` comes next.
			}
		}
		sync()
		instance.on('styledata', sync)
		return () => {
			instance.off('styledata', sync)
		}
	}, [map, tilesUrl, enabled, relief, hillshade, exaggeration])
}

function useTerrainCamera(
	map: () => ReturnType<MapRef['getMap']> | undefined,
	enabled: boolean,
	shown3d: boolean,
) {
	const wasShownRef = useRef(false)
	const resumePitchRef = useRef<number | null>(null)
	const firstRef = useRef(true)
	useEffect(() => {
		const instance = map()
		if (!instance) return
		const first = firstRef.current
		firstRef.current = false
		if (!enabled) resumePitchRef.current = null
		if (wasShownRef.current === shown3d) return
		wasShownRef.current = shown3d
		if (shown3d) {
			const pitch = resumePitchRef.current ?? TERRAIN_PITCH
			resumePitchRef.current = null
			// At mount (box kept ticked), no animation the first framing would cut short.
			if (first) instance.jumpTo({ pitch })
			else instance.easeTo({ pitch })
		} else if (enabled) {
			// A tool opens: flat at once, before any click can land.
			resumePitchRef.current = instance.getPitch()
			instance.jumpTo({ pitch: 0 })
		} else {
			resumePitchRef.current = null
			instance.easeTo({ pitch: 0 })
		}
	}, [map, enabled, shown3d])
}

// The relief moves markers on screen once its tiles arrive: one more layout pass.
function useTerrainSettled(
	map: () => ReturnType<MapRef['getMap']> | undefined,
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
	const { available, enabled, setEnabled, switchTo2d } = useTerrainEnabled(tilesUrl)
	const [exaggeration, setExaggerationState] = useState(() =>
		loadTerrainExaggeration(window.localStorage),
	)
	const map = useCallback(
		() => (mapLoaded ? mapRef.current?.getMap() : undefined),
		[mapLoaded, mapRef],
	)
	const shown3d = enabled && !flat
	const hillshade = basemapTakesHillshade(styleId)
	const tiles = tilesUrl ?? ''
	useTerrainSources(map, { tilesUrl: tiles, enabled, relief: shown3d, hillshade, exaggeration })
	useTerrainCamera(map, enabled, shown3d)
	useTerrainSettled(map, enabled, onSettled)

	const setExaggeration = useCallback((value: TerrainExaggeration) => {
		setExaggerationState(value)
		persistTerrainExaggeration(window.localStorage, value)
	}, [])
	return { available, enabled, setEnabled, switchTo2d, exaggeration, setExaggeration, shown3d }
}
