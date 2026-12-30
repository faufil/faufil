import { useEffect, useRef } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { type TerrainState, syncRelief, syncTerrain } from '@/lib/map-terrain'

// Keeps the terrain in step with the box and, while `flat` (a tool that records a place is
// open), lays the map flat and gives its 3D view back when the tool closes.
export function useTerrainSources(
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
		// The relief seen from afar follows the zoom, frame by frame.
		const followZoom = () => {
			try {
				syncRelief(instance, stateRef.current)
			} catch {
				// Same as above: the terrain comes back with the basemap's `styledata`.
			}
		}
		sync()
		instance.on('styledata', sync)
		instance.on('zoom', followZoom)
		return () => {
			instance.off('styledata', sync)
			instance.off('zoom', followZoom)
		}
	}, [map, tilesUrl, enabled, relief, hillshade, exaggeration])
}
