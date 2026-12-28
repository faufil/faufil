import { describe, expect, it } from 'vitest'

import { type SpiderfyScreenPoint, groupCollidingMarkers } from './asset-spiderfy'

function pt(id: string, x: number, y: number, padPx?: number): SpiderfyScreenPoint {
	return { id, x, y, padPx }
}

// A marker's map badges count in its footprint: a badged Moyen does not
// cover its neighbour.
describe('groupCollidingMarkers with badge padding', () => {
	it('groups a badged marker with a neighbour just outside the bare threshold', () => {
		expect(groupCollidingMarkers([pt('a', 0, 0), pt('b', 30, 0)], 24)).toHaveLength(2)
		expect(groupCollidingMarkers([pt('a', 0, 0, 8), pt('b', 30, 0)], 24)).toHaveLength(1)
	})

	it('spaces a pile by the threshold plus twice its widest pad', () => {
		const [pile] = groupCollidingMarkers([pt('a', 0, 0, 8), pt('b', 5, 0, 3)], 24)
		expect(pile.separationPx).toBe(40)
		const [plain] = groupCollidingMarkers([pt('c', 0, 0), pt('d', 5, 0)], 24)
		expect(plain.separationPx).toBe(24)
	})
})
