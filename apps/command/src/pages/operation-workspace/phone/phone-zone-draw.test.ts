import { TerraDraw, TerraDrawPolygonMode } from 'terra-draw'
import { describe, expect, it, vi } from 'vitest'

import { HeadlessAdapter } from '../terra-draw-adapter.test-kit'
import {
	MIN_ZONE_VERTICES,
	cancelPolygonDraw,
	drawnVertexCount,
	finishPolygonDraw,
} from './phone-zone-draw'

// A Zone drawn with a finger, against terra-draw itself: each touch is a
// vertex, « Annuler » leaves nothing, « Terminer » closes the shape through the usual 'finish'.

// A map 1000 px per degree: a touch at (5100, 44000) is the place 5.1° E, 44° N.
class TouchAdapter extends HeadlessAdapter {
	override project(lng: number, lat: number) {
		return { x: lng * 1000, y: lat * 1000 }
	}
	override unproject(x: number, y: number) {
		return { lng: x / 1000, lat: y / 1000 }
	}
	override getLngLatFromEvent(event: PointerEvent | MouseEvent) {
		return { lng: event.clientX / 1000, lat: event.clientY / 1000 }
	}
}

function touch(element: HTMLElement, [lng, lat]: [number, number]) {
	for (const type of ['pointerdown', 'pointerup']) {
		const event = new MouseEvent(type, { clientX: lng * 1000, clientY: lat * 1000, button: 0 })
		Object.defineProperty(event, 'isPrimary', { value: true })
		element.dispatchEvent(event)
	}
}

const corners: [number, number][] = [
	[5.0, 44.0],
	[5.1, 44.0],
	[5.1, 44.1],
	[5.0, 44.1],
]

function startDrawing() {
	const adapter = new TouchAdapter()
	const draw = new TerraDraw({ adapter, modes: [new TerraDrawPolygonMode()] })
	const finished = vi.fn()
	draw.on('finish', (id) => finished(draw.getSnapshotFeature(id)?.geometry))
	draw.start()
	draw.setMode('polygon')
	return { draw, element: adapter.getMapEventElement(), finished }
}

describe('drawing a Zone with a finger', () => {
	it('counts each touch as a vertex', () => {
		const { draw, element } = startDrawing()
		corners.forEach((corner, index) => {
			touch(element, corner)
			expect(drawnVertexCount(draw)).toBe(index + 1)
		})
	})

	it('draws four vertices, cancels, starts again and finishes', () => {
		const { draw, element, finished } = startDrawing()
		for (const corner of corners) touch(element, corner)

		// « Annuler »: the shape is dropped, then the workspace stops the session.
		cancelPolygonDraw(element)
		draw.stop()
		expect(draw.getSnapshot()).toHaveLength(0)
		expect(finished).not.toHaveBeenCalled()

		draw.start()
		draw.setMode('polygon')
		for (const corner of corners) touch(element, corner)
		finishPolygonDraw(element)

		expect(finished).toHaveBeenCalledOnce()
		expect(finished.mock.calls[0]?.[0]).toEqual({
			type: 'Polygon',
			coordinates: [[...corners, corners[0]]],
		})
	})

	it('cannot finish under three vertices', () => {
		const { draw, element, finished } = startDrawing()
		touch(element, corners[0] as [number, number])
		touch(element, corners[1] as [number, number])
		expect(drawnVertexCount(draw)).toBeLessThan(MIN_ZONE_VERTICES)
		finishPolygonDraw(element)
		expect(finished).not.toHaveBeenCalled()
	})
})
