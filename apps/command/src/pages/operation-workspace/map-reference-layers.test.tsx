import { act, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { CALQUE_FOCUS_VEIL } from './map-layer-objects'
import { MapReferenceLayers } from './map-reference-layers'
import type { MapReferenceLayerRow } from './use-map-reference-layers'
import { REFERENCE_LAYERS_ANCHOR } from './use-reference-layers-order'

// A raster Source switched on after the map is mounted lands under the
// operational layers and the veil, not on top of the style.

// The style's layer stack, bottom first, with MapLibre's addLayer/moveLayer
// semantics: no `before` = on top. Every change fires `styledata`, as a real
// style does, so a listener that keeps moving would loop and hit the cap.
const stack = vi.hoisted(() => {
	const ids: string[] = []
	const listeners = new Set<() => void>()
	let events = 0
	const styledata = () => {
		events += 1
		if (events > 50) throw new Error('styledata loop')
		for (const listener of [...listeners]) listener()
	}
	const insert = (id: string, before?: string) => {
		const at = before === undefined ? ids.length : ids.indexOf(before)
		if (at < 0) throw new Error(`no layer ${before}`)
		ids.splice(at, 0, id)
	}
	return {
		ids,
		map: {
			getLayer: (id: string) => (ids.includes(id) ? { id } : undefined),
			getLayersOrder: () => [...ids],
			addLayer: (id: string) => {
				insert(id)
				styledata()
			},
			moveLayer: (id: string, before?: string) => {
				ids.splice(ids.indexOf(id), 1)
				insert(id, before)
				styledata()
			},
			on: (_: string, listener: () => void) => listeners.add(listener),
			off: (_: string, listener: () => void) => listeners.delete(listener),
		},
		styledata,
		reset: () => {
			ids.splice(0, ids.length, 'basemap')
			events = 0
		},
	}
})

// Like @vis.gl/react-maplibre's <Layer> without a `beforeId`: added on top.
vi.mock('react-map-gl/maplibre', () => ({
	useMap: () => ({ current: { getMap: () => stack.map } }),
	Source: ({ children }: { children: ReactNode }) => <>{children}</>,
	Layer: ({ id }: { id: string }) => {
		if (!stack.map.getLayer(id)) stack.map.addLayer(id)
		return null
	},
}))
// No Image calée here: the tree is empty and nothing is being placed.
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: undefined }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ layer: { tree: { queryOptions: () => ({}) } } }),
}))
vi.mock('./workspace-context', () => ({ useOptionalOperationWorkspace: () => null }))

function raster(id: string): MapReferenceLayerRow {
	return {
		id,
		name: id,
		sourceLabel: 'IGN',
		urlTemplate: `https://tiles.example/${id}/{z}/{x}/{y}.png`,
		attribution: '',
		opacity: 100,
	}
}

const OPERATIONAL = [REFERENCE_LAYERS_ANCHOR, 'layer-objects-point', CALQUE_FOCUS_VEIL]

function mountOperationalLayers() {
	act(() => {
		stack.ids.push(...OPERATIONAL)
		stack.styledata()
	})
}

describe('MapReferenceLayers', () => {
	it('puts a raster switched on mid-session under the operational layers and the veil', () => {
		stack.reset()
		const view = render(<MapReferenceLayers operationId="op" layers={[]} />)
		mountOperationalLayers()

		view.rerender(<MapReferenceLayers operationId="op" layers={[raster('a')]} />)

		expect(stack.ids).toEqual(['basemap', 'map-layer-a-layer', ...OPERATIONAL])
	})

	it('keeps the catalog order among rasters switched on at different times', () => {
		stack.reset()
		const view = render(<MapReferenceLayers operationId="op" layers={[raster('b')]} />)
		mountOperationalLayers()

		view.rerender(<MapReferenceLayers operationId="op" layers={[raster('a'), raster('b')]} />)

		expect(stack.ids).toEqual(['basemap', 'map-layer-a-layer', 'map-layer-b-layer', ...OPERATIONAL])
	})

	it('puts the rasters back under the anchor after the style is rebuilt', () => {
		stack.reset()
		render(<MapReferenceLayers operationId="op" layers={[raster('a')]} />)
		mountOperationalLayers()

		// A basemap switch: the operational layers come back before the raster.
		act(() => {
			stack.ids.splice(0, stack.ids.length, 'satellite', ...OPERATIONAL, 'map-layer-a-layer')
			stack.styledata()
		})

		expect(stack.ids).toEqual(['satellite', 'map-layer-a-layer', ...OPERATIONAL])
	})
})
