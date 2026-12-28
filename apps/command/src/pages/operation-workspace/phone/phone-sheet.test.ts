import { describe, expect, it } from 'vitest'

import {
	SHEET_LOW_PX,
	clampSheetPx,
	mapBottomInset,
	nextSheetHeight,
	settleSheet,
	sheetPx,
	swipeVelocity,
} from './phone-sheet'

// The three heights of the panel over the map, on a 600 px tall area.
const AREA = 600

describe('sheetPx', () => {
	it('gives 118 px, half the area and the area minus a 12 px strip', () => {
		expect(sheetPx('low', AREA)).toBe(SHEET_LOW_PX)
		expect(sheetPx('medium', AREA)).toBe(300)
		expect(sheetPx('high', AREA)).toBe(588)
	})
})

describe('clampSheetPx', () => {
	it('keeps a dragged panel between the low and the high height', () => {
		expect(clampSheetPx(40, AREA)).toBe(SHEET_LOW_PX)
		expect(clampSheetPx(420, AREA)).toBe(420)
		expect(clampSheetPx(900, AREA)).toBe(588)
		// An area too short for three heights: the low one wins.
		expect(clampSheetPx(300, 100)).toBe(SHEET_LOW_PX)
	})
})

describe('settleSheet', () => {
	it('places a slow release at the nearest height', () => {
		expect(settleSheet({ px: 190, velocity: 0, areaPx: AREA })).toBe('low')
		expect(settleSheet({ px: 260, velocity: 0.1, areaPx: AREA })).toBe('medium')
		expect(settleSheet({ px: 470, velocity: -0.1, areaPx: AREA })).toBe('high')
	})

	it('sends a quick swipe to the next height in its direction', () => {
		// Just above the low height, moving up fast: medium, not back to low.
		expect(settleSheet({ px: 140, velocity: 1, areaPx: AREA })).toBe('medium')
		// Just under the high height, moving down fast: medium, not back to high.
		expect(settleSheet({ px: 560, velocity: -1, areaPx: AREA })).toBe('medium')
		// Past medium, moving up fast: high.
		expect(settleSheet({ px: 320, velocity: 1, areaPx: AREA })).toBe('high')
	})

	it('stays at the end when a quick swipe goes past it', () => {
		expect(settleSheet({ px: 588, velocity: 2, areaPx: AREA })).toBe('high')
		expect(settleSheet({ px: SHEET_LOW_PX, velocity: -2, areaPx: AREA })).toBe('low')
	})
})

describe('swipeVelocity', () => {
	it('measures upward movement in px per ms over the last 100 ms', () => {
		const samples = [
			{ y: 700, t: 0 },
			{ y: 600, t: 300 },
			{ y: 560, t: 340 },
			{ y: 500, t: 400 },
		]
		// From t = 300 to t = 400: 100 px up in 100 ms.
		expect(swipeVelocity(samples)).toBe(1)
	})

	it('is 0 with one sample, or none', () => {
		expect(swipeVelocity([])).toBe(0)
		expect(swipeVelocity([{ y: 10, t: 5 }])).toBe(0)
	})
})

describe('nextSheetHeight', () => {
	it('goes from low to medium, to high, then back to low', () => {
		expect(nextSheetHeight('low')).toBe('medium')
		expect(nextSheetHeight('medium')).toBe('high')
		expect(nextSheetHeight('high')).toBe('low')
	})
})

describe('mapBottomInset', () => {
	it('is the height of the panel, capped at medium when the map is hidden', () => {
		expect(mapBottomInset('low', AREA)).toBe(SHEET_LOW_PX)
		expect(mapBottomInset('medium', AREA)).toBe(300)
		expect(mapBottomInset('high', AREA)).toBe(300)
	})
})
