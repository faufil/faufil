import { act, renderHook } from '@testing-library/react'
import type { RefObject } from 'react'
import type { TerraDraw } from 'terra-draw'
import { describe, expect, it } from 'vitest'

import { useDrawnVertexCount } from './use-drawn-vertex-count'

// A terra-draw drawing a polygon of `vertices` vertices, which says so on each 'change'.
function fakeDraw() {
	const listeners: (() => void)[] = []
	let vertices = 0
	const draw = {
		on: (_event: 'change', listener: () => void) => listeners.push(listener),
		off: () => {},
		getSnapshot: () => [
			{
				properties: { mode: 'polygon', currentlyDrawing: true, committedCoordinateCount: vertices },
			},
		],
	}
	const touch = () => {
		vertices += 1
		for (const listener of listeners) listener()
	}
	return { draw: draw as unknown as TerraDraw, touch }
}

const nextFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

describe('useDrawnVertexCount', () => {
	it('follows the vertices of the polygon being drawn', async () => {
		const { draw, touch } = fakeDraw()
		const ref = { current: draw }
		const { result } = renderHook(() => useDrawnVertexCount(ref, true))
		act(() => touch())
		act(() => touch())
		expect(result.current).toBe(2)
	})

	// « Dessiner » can be touched before the map has loaded, when terra-draw does not
	// exist yet: the count must still follow the vertices once it does.
	it('follows a terra-draw created after the drawing started', async () => {
		const ref: RefObject<TerraDraw | null> = { current: null }
		const { result } = renderHook(() => useDrawnVertexCount(ref, true))
		await nextFrame()

		const { draw, touch } = fakeDraw()
		ref.current = draw
		await nextFrame()
		act(() => {
			for (let i = 0; i < 4; i++) touch()
		})
		expect(result.current).toBe(4)
	})
})
