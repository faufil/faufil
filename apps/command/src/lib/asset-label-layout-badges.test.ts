import { describe, expect, it } from 'vitest'

import { type LabelAnchor, layoutMarkerLabels } from './asset-label-layout'

function anchor(id: string, x: number, y: number, markerRadius?: number): LabelAnchor {
	return { id, x, y, width: 60, height: 16, markerRadius }
}

// A badged Moyen's marker is bigger: no neighbour's label lands on its
// badges, and its own label starts outside them.
describe('layoutMarkerLabels with badged markers', () => {
	it("keeps a neighbour's label off a badged marker", () => {
		// A's label below (centre y 24, box 13..35 with padding) clears a bare marker at y 50
		// (box 38..62), not a badged one (radius 20, box 30..70).
		const bare = layoutMarkerLabels([anchor('a', 0, 0), anchor('b', 0, 50)])
		expect(bare.get('a')?.side).toBe('bottom')
		const badged = layoutMarkerLabels([anchor('a', 0, 0), anchor('b', 0, 50, 20)])
		expect(badged.get('a')?.side).not.toBe('bottom')
	})

	it("starts a badged marker's own label outside its badges", () => {
		const placement = layoutMarkerLabels([anchor('a', 0, 0, 20)]).get('a')
		expect(placement).toEqual({ dx: 0, dy: 20 + 4 + 8, side: 'bottom' })
	})
})
