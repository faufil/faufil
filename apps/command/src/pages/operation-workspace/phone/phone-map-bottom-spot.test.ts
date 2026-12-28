import { describe, expect, it } from 'vitest'

import { phoneMapBottomSpot } from './phone-map-bottom-spot'

const idle = {
	phoneSheet: { mapInset: 300 },
	drawModeActive: false,
	poiPlacement: { placing: false },
	editingZone: null,
}

describe('phoneMapBottomSpot', () => {
	it('lifts a control above the phone panel', () => {
		expect(phoneMapBottomSpot(idle)).toEqual({ lift: { bottom: 312 }, taken: false })
	})

	// The bar of « Annuler » / « Terminer » goes there.
	it('is taken while a Zone is drawn or reshaped, or a point placed', () => {
		const gestures = [
			{ drawModeActive: true },
			{ poiPlacement: { placing: true } },
			{ editingZone: { id: 'zone-1' } },
		]
		for (const gesture of gestures) {
			expect(phoneMapBottomSpot({ ...idle, ...gesture }).taken).toBe(true)
		}
	})

	it('changes nothing on a desktop, even during a gesture', () => {
		const desktop = { ...idle, phoneSheet: { mapInset: 0 }, drawModeActive: true }
		expect(phoneMapBottomSpot(desktop)).toEqual({ lift: undefined, taken: false })
	})
})
