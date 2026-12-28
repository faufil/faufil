import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { revealingMapLocate, usePhoneSheet } from './use-phone-sheet'

// « Localiser » from a list brings the panel back to medium when it hid the map.

function locate() {
	return {
		locateTarget: null,
		locatePoiOrZone: vi.fn(),
		showOnMap: vi.fn(),
		locatePoints: vi.fn(),
		panMapTo: vi.fn(),
	}
}

describe('usePhoneSheet', () => {
	it('opens at medium', () => {
		const { result } = renderHook(() => usePhoneSheet())
		expect(result.current.sheetHeight).toBe('medium')
	})

	it('brings a full-screen panel to medium to show the map, and leaves the others', () => {
		const { result } = renderHook(() => usePhoneSheet())
		act(() => result.current.setSheetHeight('high'))
		act(() => result.current.revealMap())
		expect(result.current.sheetHeight).toBe('medium')
		act(() => result.current.setSheetHeight('low'))
		act(() => result.current.revealMap())
		expect(result.current.sheetHeight).toBe('low')
	})
})

describe('revealingMapLocate', () => {
	it('reveals the map, then passes every request on unchanged', () => {
		const inner = locate()
		const revealMap = vi.fn()
		const wrapped = revealingMapLocate(inner, revealMap)
		wrapped.locatePoiOrZone('poi', 'p-1')
		wrapped.showOnMap('a-1', { lat: 44.7, lon: 5.4 })
		wrapped.locatePoints([{ lat: 44.7, lon: 5.4 }])
		wrapped.panMapTo({ lat: 44.7, lon: 5.4 })
		expect(revealMap).toHaveBeenCalledTimes(4)
		expect(inner.locatePoiOrZone).toHaveBeenCalledWith('poi', 'p-1')
		expect(inner.showOnMap).toHaveBeenCalledWith('a-1', { lat: 44.7, lon: 5.4 })
		expect(inner.locatePoints).toHaveBeenCalledWith([{ lat: 44.7, lon: 5.4 }])
		expect(inner.panMapTo).toHaveBeenCalledWith({ lat: 44.7, lon: 5.4 })
	})
})
