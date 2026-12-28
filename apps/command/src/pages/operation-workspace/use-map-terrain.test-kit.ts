import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import { vi } from 'vitest'

// A MapLibre map reduced to what the terrain hook drives: sources, terrain, pitch.
export function fakeMap() {
	const sources = new Map<string, { tiles?: string[] }>()
	const layers = new Set<string>()
	const listeners = new Map<string, Set<(event?: unknown) => void>>()
	let terrain: { source: string; exaggeration?: number } | null = null
	let pitch = 0
	const map = {
		getSource: (id: string) => sources.get(id),
		addSource: vi.fn((id: string, source: { tiles?: string[] }) => sources.set(id, source)),
		removeSource: (id: string) => sources.delete(id),
		getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
		addLayer: (layer: { id: string }) => layers.add(layer.id),
		removeLayer: (id: string) => layers.delete(id),
		getTerrain: () => terrain,
		setTerrain: (next: typeof terrain) => {
			terrain = next
		},
		getStyle: () => ({ layers: [] }),
		getPitch: () => pitch,
		jumpTo: vi.fn(({ pitch: next }: { pitch: number }) => {
			pitch = next
		}),
		easeTo: vi.fn(({ pitch: next }: { pitch: number }) => {
			pitch = next
		}),
		on: (type: string, listener: (event?: unknown) => void) => {
			if (!listeners.has(type)) listeners.set(type, new Set())
			listeners.get(type)?.add(listener)
		},
		off: (type: string, listener: (event?: unknown) => void) =>
			listeners.get(type)?.delete(listener),
		once: (type: string, listener: () => void) => {
			const wrapped = () => {
				listeners.get(type)?.delete(wrapped)
				listener()
			}
			map.on(type, wrapped)
		},
	}
	const fire = (type: string, event?: unknown) => {
		for (const listener of [...(listeners.get(type) ?? [])]) listener(event)
	}
	const mapRef = { current: { getMap: () => map } } as unknown as RefObject<MapRef | null>
	return { map, mapRef, sources, fire, terrain: () => terrain, pitch: () => pitch }
}
