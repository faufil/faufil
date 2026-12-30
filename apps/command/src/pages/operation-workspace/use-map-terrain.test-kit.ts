import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { vi } from 'vitest'

import { fakeTerrainMap } from '@/lib/map-terrain.test-kit'

// A MapLibre map reduced to what the terrain hook drives: terrain, zoom, pitch and events.
export function fakeMap(zoom = 13) {
	const base = fakeTerrainMap([], zoom)
	const listeners = new Map<string, Set<(event?: unknown) => void>>()
	let pitch = 0
	const tilt = ({ pitch: next }: { pitch: number }) => {
		pitch = next
	}
	const on = (type: string, listener: (event?: unknown) => void) => {
		if (!listeners.has(type)) listeners.set(type, new Set())
		listeners.get(type)?.add(listener)
	}
	const map = Object.assign(base.map, {
		addSource: vi.fn(base.map.addSource),
		getPitch: () => pitch,
		jumpTo: vi.fn(tilt),
		easeTo: vi.fn(tilt),
		on,
		off: (type: string, listener: (event?: unknown) => void) =>
			listeners.get(type)?.delete(listener),
		once: (type: string, listener: () => void) => {
			const wrapped = () => {
				listeners.get(type)?.delete(wrapped)
				listener()
			}
			on(type, wrapped)
		},
	})
	const fire = (type: string, event?: unknown) => {
		for (const listener of [...(listeners.get(type) ?? [])]) listener(event)
	}
	const mapRef = { current: { getMap: () => map } } as unknown as RefObject<MapRef | null>
	return { map, mapRef, sources: base.sources, fire, terrain: base.terrain, pitch: () => pitch }
}
