import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { TerraDraw } from 'terra-draw'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { LayerDrawTool } from '../use-layer-workspace'
import { PhoneLayerDrawBar, committedVertexCount } from './phone-layer-draw'

// An Objet de calque drawn with a finger: the bar of a Zone, « Terminer » once the
// line has two vertices or the polygon three, none for a point (a touch places it).

const setSheetHeight = vi.fn()
vi.mock('../workspace-context', () => ({
	useOperationWorkspace: () => ({ phoneSheet: { mapInset: 300, setSheetHeight } }),
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

// terra-draw's polygon counts its vertices; its line only grows, ending on the moving point.
function fakeDraw(mode: string) {
	let committed = 0
	const listeners = new Set<() => void>()
	const sketch = () =>
		mode === 'layer-line'
			? {
					properties: { mode },
					geometry: { type: 'LineString', coordinates: Array(committed + 1).fill([0, 0]) },
				}
			: { properties: { mode, committedCoordinateCount: committed }, geometry: { type: 'Polygon' } }
	const draw = {
		getSnapshot: () => (committed === 0 ? [] : [sketch()]),
		on: (_event: string, listener: () => void) => listeners.add(listener),
		off: (_event: string, listener: () => void) => listeners.delete(listener),
	}
	const place = () => {
		committed += 1
		for (const listener of listeners) listener()
	}
	return { draw: draw as unknown as TerraDraw, place }
}

function renderBar(tool: LayerDrawTool, mode: string) {
	const { draw, place } = fakeDraw(mode)
	const setDrawTool = vi.fn()
	const bar = (drawTool: LayerDrawTool | null) => (
		<I18nextProvider i18n={i18n}>
			<PhoneLayerDrawBar
				draw={{ terraDrawRef: { current: draw }, mapRef: { current: null } }}
				layerWorkspace={{ drawTool, setDrawTool, editingShapeId: null } as never}
				shown
				onSaveShape={vi.fn()}
				onCancelShape={vi.fn()}
			/>
		</I18nextProvider>
	)
	const { rerender } = render(bar(tool))
	return { place, setDrawTool, end: () => rerender(bar(null)) }
}

describe('committedVertexCount', () => {
	it('reads the vertices placed on the shape of that mode only', () => {
		const { draw, place } = fakeDraw('layer-line')
		place()
		place()
		expect(committedVertexCount(draw, 'layer-line')).toBe(2)
		expect(committedVertexCount(draw, 'layer-polygon')).toBe(0)
	})

	it('reads the count a polygon keeps', () => {
		const { draw, place } = fakeDraw('layer-polygon')
		for (let i = 0; i < 3; i++) place()
		expect(committedVertexCount(draw, 'layer-polygon')).toBe(3)
	})
})

describe('PhoneLayerDrawBar', () => {
	it('finishes a line from its second vertex', () => {
		const { place } = renderBar('LineString', 'layer-line')
		const finish = screen.getByRole('button', { name: 'Terminer' }) as HTMLButtonElement

		act(place)
		expect(finish.disabled).toBe(true)
		act(place)
		expect(finish.disabled).toBe(false)
	})

	it('has no « Terminer » for a point, and « Annuler » ends the tool', () => {
		const { setDrawTool } = renderBar('Point', 'layer-point')

		expect(screen.getByText('Touchez la carte pour placer le point.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Terminer' })).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(setDrawTool).toHaveBeenCalledWith(null)
	})

	it('raises the panel to half height once the drawing ends', () => {
		const { end } = renderBar('Polygon', 'layer-polygon')
		expect(setSheetHeight).not.toHaveBeenCalled()

		end()

		expect(setSheetHeight).toHaveBeenCalledWith('medium')
	})
})
