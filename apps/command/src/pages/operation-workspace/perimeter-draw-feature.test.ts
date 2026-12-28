import type { OperationPerimeter } from '@faufil/domain'
import { TerraDraw, TerraDrawRectangleMode, TerraDrawSelectMode } from 'terra-draw'
import { describe, expect, it } from 'vitest'

import { loadPerimeterIntoDraw } from './perimeter-draw-feature'
import { HeadlessAdapter } from './terra-draw-adapter.test-kit'

// A real TerraDraw instance (its own store and id strategy, not a mock):
// the bug was terra-draw's default id strategy silently refusing the fixed
// 'operation-perimeter' id. Only the map adapter is a stand-in, since jsdom
// has no MapLibre to bind to.
function createDraw({ refuseRectangles = false } = {}) {
	const draw = new TerraDraw({
		adapter: new HeadlessAdapter(),
		modes: [
			new TerraDrawRectangleMode(
				refuseRectangles ? { validation: () => ({ valid: false, reason: 'refused' }) } : {},
			),
			new TerraDrawSelectMode({
				flags: { rectangle: { feature: { draggable: true } } },
			}),
		],
	})
	draw.start()
	return draw
}

const saved: OperationPerimeter = { west: 5.3, south: 44.7, east: 5.5, north: 44.8 }
const suggested: OperationPerimeter = { west: 5.1, south: 44.6, east: 5.6, north: 44.9 }

describe('loadPerimeterIntoDraw', () => {
	it('adds the saved Périmètre and selects it', () => {
		const draw = createDraw()
		const id = loadPerimeterIntoDraw(draw, saved)
		expect(id).not.toBeNull()
		expect(draw.getMode()).toBe('select')
		const feature = draw.getSnapshotFeature(id as string)
		expect(feature?.properties.mode).toBe('rectangle')
		expect(feature?.properties.selected).toBe(true)
	})

	it('replaces it with the suggested Périmètre and selects that one', () => {
		const draw = createDraw()
		const first = loadPerimeterIntoDraw(draw, saved)
		draw.removeFeatures([first as string])
		const id = loadPerimeterIntoDraw(draw, suggested)
		expect(id).not.toBeNull()
		expect(draw.getSnapshot()).toHaveLength(1)
		const feature = draw.getSnapshotFeature(id as string)
		expect(feature?.geometry.coordinates[0]).toContainEqual([suggested.west, suggested.south])
		expect(feature?.properties.selected).toBe(true)
	})

	it('starts a blank rectangle draw when terra-draw refuses the shape', () => {
		const draw = createDraw({ refuseRectangles: true })
		let id: ReturnType<typeof loadPerimeterIntoDraw> | undefined
		expect(() => {
			id = loadPerimeterIntoDraw(draw, saved)
		}).not.toThrow()
		expect(id).toBeNull()
		expect(draw.getMode()).toBe('rectangle')
		expect(draw.getSnapshot()).toHaveLength(0)
	})
})
