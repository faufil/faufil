import { describe, expect, it } from 'vitest'

import {
	BILLBOARD_MAX_STEPS,
	type BillboardAnchor,
	type BillboardPlacement,
	billboardLabelBox,
	billboardStemHeight,
	layoutBillboards,
	unfanMoyens,
} from './asset-billboard-layout'
import { SPIDERFY_CIRCLE_MAX } from './asset-spiderfy'

const anchor = (id: string, x: number, y: number, extra: Partial<BillboardAnchor> = {}) => ({
	id,
	x,
	y,
	width: 90,
	...extra,
})

function placementOf(placements: Map<string, BillboardPlacement>, id: string) {
	const placement = placements.get(id)
	if (!placement) throw new Error(`no placement for ${id}`)
	return placement
}

function overlapping(anchors: BillboardAnchor[], placements: Map<string, BillboardPlacement>) {
	const boxes = anchors.map((item) => billboardLabelBox(item, placementOf(placements, item.id)))
	let count = 0
	for (let i = 0; i < boxes.length; i++) {
		for (let j = i + 1; j < boxes.length; j++) {
			const [a, b] = [boxes[i], boxes[j]]
			if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) count++
		}
	}
	return count
}

describe('layoutBillboards', () => {
	it('keeps a lone Moyen on the shortest stem with its full label', () => {
		const placements = layoutBillboards([anchor('a', 200, 300)])
		expect(placements.get('a')).toEqual({ step: 0, iconOnly: false })
	})

	it('raises the second of two close Moyens, their rings untouched', () => {
		const anchors = [anchor('a', 200, 300), anchor('b', 230, 300)]
		const placements = layoutBillboards(anchors)
		expect(placementOf(placements, 'a').step).toBe(0)
		expect(placementOf(placements, 'b').step).toBe(1)
		expect(placementOf(placements, 'b').iconOnly).toBe(false)
		expect(overlapping(anchors, placements)).toBe(0)
	})

	it('stacks Moyens at the same position on one stem, one step each', () => {
		const anchors = [anchor('a', 200, 300), anchor('b', 200, 300), anchor('c', 200, 300)]
		const placements = layoutBillboards(anchors)
		expect(anchors.map((item) => placementOf(placements, item.id).step)).toEqual([0, 1, 2])
		expect(overlapping(anchors, placements)).toBe(0)
	})

	it('shrinks to the icon past the last step when ten Moyens are packed together', () => {
		const anchors = Array.from({ length: 10 }, (_, i) => anchor(`m${i}`, 200 + i * 4, 300))
		const placements = layoutBillboards(anchors)
		const all = anchors.map((item) => placementOf(placements, item.id))
		expect(all.filter((p) => !p.iconOnly)).toHaveLength(BILLBOARD_MAX_STEPS + 1)
		expect(all.some((p) => p.iconOnly)).toBe(true)
		expect(all.every((p) => p.step <= BILLBOARD_MAX_STEPS)).toBe(true)
	})

	it('rises above a neighbouring POI marker', () => {
		const lone = layoutBillboards([anchor('a', 200, 300)])
		const box = billboardLabelBox(anchor('a', 200, 300), placementOf(lone, 'a'))
		const poi = { x: box.left + 20, y: (box.top + box.bottom) / 2, width: 24, height: 24 }
		const placements = layoutBillboards([anchor('a', 200, 300)], [poi])
		expect(placementOf(placements, 'a').step).toBeGreaterThan(0)
	})

	it('serves the Moyen in Alerte first, whatever its position', () => {
		const anchors = [anchor('a', 200, 300), anchor('alarm', 200, 300, { priority: 1 })]
		const placements = layoutBillboards(anchors)
		expect(placementOf(placements, 'alarm').step).toBe(0)
		expect(placementOf(placements, 'a').step).toBe(1)
	})

	it('shows only the icon when names are hidden', () => {
		const placements = layoutBillboards([anchor('a', 200, 300, { iconOnly: true })])
		expect(placements.get('a')).toEqual({ step: 0, iconOnly: true })
	})

	it('gives the same result whatever the input order', () => {
		const anchors = [anchor('a', 200, 300), anchor('b', 210, 300), anchor('c', 220, 310)]
		const forward = layoutBillboards(anchors)
		const backward = layoutBillboards([...anchors].reverse())
		expect([...backward.entries()].sort()).toEqual([...forward.entries()].sort())
	})
})

describe('billboardStemHeight', () => {
	it('adds one step per level', () => {
		expect(billboardStemHeight(1) - billboardStemHeight(0)).toBe(
			billboardStemHeight(2) - billboardStemHeight(1),
		)
	})
})

describe('unfanMoyens', () => {
	const cluster = (ids: string[]) => ({ ids, anchor: { x: 0, y: 0 }, separationPx: 30 })

	it('turns each Moyen of a small pile into a lone marker, POI kept as a fan', () => {
		const result = unfanMoyens([cluster(['asset:a', 'asset:b', 'poi:p', 'poi:q'])])
		expect(result.map((item) => item.ids)).toEqual([['asset:a'], ['asset:b'], ['poi:p', 'poi:q']])
	})

	it('leaves a lone POI of the pile alone too', () => {
		const result = unfanMoyens([cluster(['asset:a', 'poi:p'])])
		expect(result.map((item) => item.ids)).toEqual([['asset:a'], ['poi:p']])
	})

	it('keeps a pile past SPIDERFY_CIRCLE_MAX as the one point that counts', () => {
		const ids = Array.from({ length: SPIDERFY_CIRCLE_MAX + 1 }, (_, i) => `asset:m${i}`)
		expect(unfanMoyens([cluster(ids)])).toEqual([cluster(ids)])
	})
})
