import type { OperationPerimeter } from '@faufil/domain'
import { TerraDraw, TerraDrawRectangleMode, TerraDrawSelectMode } from 'terra-draw'
import { describe, expect, it, vi } from 'vitest'

import { loadPerimeterIntoDraw } from './perimeter-draw-feature'
import { startPerimeterDrawSession } from './perimeter-draw-session'
import { HeadlessAdapter, RecordingAdapter } from './terra-draw-adapter.test-kit'

// « Proposer un cadre » computes a frame with 15 decimals and pasted coordinates
// can carry 12. terra-draw refuses more than 9, so the map showed no frame at all.
// A real TerraDraw instance, so its own precision check runs.
function createDraw() {
	const draw = new TerraDraw({
		adapter: new HeadlessAdapter(),
		modes: [
			new TerraDrawRectangleMode(),
			new TerraDrawSelectMode({ flags: { rectangle: { feature: { draggable: true } } } }),
		],
	})
	draw.start()
	return draw
}

const proposed: OperationPerimeter = {
	west: 5.123456789012345,
	south: 44.7 + 0.1 / 7, // 44.714285714285715
	east: 5.498765432109876,
	north: 44.8 + 0.1 / 3, // 44.833333333333336
}

const pasted: OperationPerimeter = {
	west: 5.123456789012,
	south: 44.712345678901,
	east: 5.498765432109,
	north: 44.887654321098,
}

describe('a Périmètre with more decimals than terra-draw accepts', () => {
	it('loads a 15-decimal proposal into the drawing, with its four corners', () => {
		const draw = createDraw()
		const id = loadPerimeterIntoDraw(draw, proposed)
		expect(id).not.toBeNull()
		expect(draw.getMode()).toBe('select')
		expect(draw.getSnapshotFeature(id as string)?.geometry.coordinates[0]).toEqual([
			[5.12346, 44.71429],
			[5.49877, 44.71429],
			[5.49877, 44.83333],
			[5.12346, 44.83333],
			[5.12346, 44.71429],
		])
	})

	it('loads pasted coordinates with 12 decimals', () => {
		const draw = createDraw()
		expect(loadPerimeterIntoDraw(draw, pasted)).not.toBeNull()
		expect(draw.getMode()).toBe('select')
	})

	it('shows the proposal on the Paramètres map', () => {
		const adapter = new RecordingAdapter()
		const session = startPerimeterDrawSession(adapter, vi.fn())
		session.show(proposed)
		const rings = adapter.last.filter((feature) => feature.geometry.type === 'Polygon')
		expect(rings).toHaveLength(1)
		expect(rings[0]?.geometry.coordinates[0]).toContainEqual([5.12346, 44.83333])
	})
})
