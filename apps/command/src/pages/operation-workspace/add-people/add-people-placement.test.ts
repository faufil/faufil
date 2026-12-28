import { describe, expect, it } from 'vitest'

import { ADD_PEOPLE_WIDTH, placeWindow } from './add-people-placement'

const viewport = { width: 1280, height: 800 }

describe('placeWindow', () => {
	it('opens beside the Pilotage panel, at its top', () => {
		expect(placeWindow({ top: 100, right: 380, bottom: 800 }, 'beside', viewport)).toEqual({
			left: 388,
			top: 108,
			maxHeight: 676,
		})
	})

	it('opens under the Participants button, aligned on its right edge', () => {
		const box = placeWindow({ top: 120, right: 1200, bottom: 152 }, 'below', viewport)
		expect(box).toEqual({ left: 1200 - ADD_PEOPLE_WIDTH, top: 160, maxHeight: 624 })
	})

	it('stays inside a narrow window', () => {
		const narrow = { width: 400, height: 700 }
		expect(placeWindow({ top: 0, right: 390, bottom: 30 }, 'below', narrow).left).toBe(8)
		expect(placeWindow({ top: 0, right: 900, bottom: 30 }, 'beside', viewport).left).toBe(
			viewport.width - ADD_PEOPLE_WIDTH - 8,
		)
	})
})
