import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
	setAssetTripDrawing,
	useAssetTripDrawing,
	useAssetTripDrawnAssetId,
} from './asset-trip-drawing'

const DRAWING = {
	assetId: 'asset-1',
	trips: [
		{ color: '#2563eb', pieces: [[[2.35, 48.85]] as [number, number][]], planned: null, marks: [] },
	],
	frameKey: 'trip-1:1',
}

afterEach(() => setAssetTripDrawing(null))

describe('the drawn Trajets store', () => {
	it('hands the drawing to the map and the drawn Moyen to the Trace, then clears both', () => {
		const drawing = renderHook(() => useAssetTripDrawing())
		const assetId = renderHook(() => useAssetTripDrawnAssetId())
		expect(drawing.result.current).toBeNull()
		expect(assetId.result.current).toBeNull()

		act(() => setAssetTripDrawing(DRAWING))
		expect(drawing.result.current).toBe(DRAWING)
		expect(assetId.result.current).toBe('asset-1')

		act(() => setAssetTripDrawing(null))
		expect(drawing.result.current).toBeNull()
		expect(assetId.result.current).toBeNull()
	})
})
