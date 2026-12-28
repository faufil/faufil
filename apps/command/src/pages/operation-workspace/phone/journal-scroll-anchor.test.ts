import { describe, expect, it } from 'vitest'

import { pickScrollAnchor, restoredScrollTop } from './journal-scroll-anchor'

// Screen coordinates, like the list's own top.
const rows = [
	{ id: 'e3', top: 0, bottom: 40 },
	{ id: 'e2', top: 40, bottom: 100 },
	{ id: 'e1', top: 100, bottom: 140 },
]

describe('pickScrollAnchor', () => {
	it('keeps no anchor at the top of the list, so a new entry shows there', () => {
		expect(pickScrollAnchor(rows, 0, 0)).toBeNull()
	})

	it('anchors on the first entry still visible at the top of the list', () => {
		expect(pickScrollAnchor(rows, 120, 50)).toEqual({ id: 'e2', offset: -10 })
		expect(pickScrollAnchor(rows, 120, 100)).toEqual({ id: 'e1', offset: 0 })
	})

	it('keeps no anchor when no entry is visible', () => {
		expect(pickScrollAnchor(rows, 200, 140)).toBeNull()
	})
})

describe('restoredScrollTop', () => {
	it('moves the list by what an entry added above pushed the anchor down', () => {
		expect(restoredScrollTop(300, { id: 'e2', offset: -10 }, 50)).toBe(360)
	})

	it('leaves the list where it is when the anchor did not move', () => {
		expect(restoredScrollTop(300, { id: 'e2', offset: -10 }, -10)).toBe(300)
	})
})
