import { describe, expect, it } from 'vitest'
import { type LabelAnchor, layoutMarkerLabels } from './asset-label-layout'

const anchor = (
	partial: Partial<LabelAnchor> & Pick<LabelAnchor, 'id' | 'x' | 'y'>,
): LabelAnchor => ({
	width: 60,
	height: 16,
	...partial,
})

describe('layoutMarkerLabels', () => {
	it('leaves a lone label under its marker, where it has always been', () => {
		const placements = layoutMarkerLabels([anchor({ id: 'a', x: 100, y: 100 })])
		expect(placements.get('a')).toEqual({ dx: 0, dy: 12 + 4 + 8, side: 'bottom' })
	})

	// A POI name goes through this same layout as a Moyen's: the
	// function only ever saw an opaque `id`, so a Moyen and a POI anchor at the same spot
	// deconflict against each other exactly like two Moyens would.
	it('deconflicts a Moyen label and a POI label the same way it would two Moyens', () => {
		const anchors = [
			anchor({ id: 'asset:m1', x: 100, y: 100 }),
			anchor({ id: 'poi:p1', x: 120, y: 100 }),
		]
		const placements = layoutMarkerLabels(anchors)
		expect(placements.size).toBe(2)

		const boxes = anchors.map((item) => {
			const placement = placements.get(item.id)
			if (!placement) throw new Error(`missing placement for ${item.id}`)
			return {
				left: item.x + placement.dx - item.width / 2,
				right: item.x + placement.dx + item.width / 2,
				top: item.y + placement.dy - item.height / 2,
				bottom: item.y + placement.dy + item.height / 2,
			}
		})
		const [first, second] = boxes
		const overlapping =
			first.left < second.right &&
			first.right > second.left &&
			first.top < second.bottom &&
			first.bottom > second.top
		expect(overlapping).toBe(false)
	})

	it('keeps far-apart labels all under their markers', () => {
		const placements = layoutMarkerLabels([
			anchor({ id: 'a', x: 0, y: 0 }),
			anchor({ id: 'b', x: 400, y: 0 }),
			anchor({ id: 'c', x: 0, y: 400 }),
		])
		for (const id of ['a', 'b', 'c']) {
			expect(placements.get(id)?.side).toBe('bottom')
		}
	})

	it('moves the second label of two near markers so the two boxes no longer overlap', () => {
		// 20px apart horizontally: both 60px-wide labels centred under their marker would
		// overlap by 40px — the reported bug.
		const anchors = [anchor({ id: 'a', x: 100, y: 100 }), anchor({ id: 'b', x: 120, y: 100 })]
		const placements = layoutMarkerLabels(anchors)
		expect(placements.size).toBe(2)

		const boxes = anchors.map((item) => {
			const placement = placements.get(item.id)
			if (!placement) throw new Error(`missing placement for ${item.id}`)
			return {
				left: item.x + placement.dx - item.width / 2,
				right: item.x + placement.dx + item.width / 2,
				top: item.y + placement.dy - item.height / 2,
				bottom: item.y + placement.dy + item.height / 2,
			}
		})
		const [first, second] = boxes
		const overlapping =
			first.left < second.right &&
			first.right > second.left &&
			first.top < second.bottom &&
			first.bottom > second.top
		expect(overlapping).toBe(false)
	})

	it('never lets a label cover a neighbouring marker badge', () => {
		// `b` sits exactly where `a`'s default "below" label would land.
		const anchors = [anchor({ id: 'a', x: 100, y: 100 }), anchor({ id: 'b', x: 100, y: 124 })]
		const placements = layoutMarkerLabels(anchors)
		const a = placements.get('a')
		if (!a) throw new Error('missing placement for a')
		const labelTop = 100 + a.dy - 8
		const labelBottom = 100 + a.dy + 8
		// `b`'s badge spans y ∈ [112, 136].
		expect(labelBottom < 112 || labelTop > 136).toBe(true)
	})

	it('stacks a vertical column of markers into separate rows', () => {
		const anchors = [
			anchor({ id: 'a', x: 100, y: 100 }),
			anchor({ id: 'b', x: 108, y: 108 }),
			anchor({ id: 'c', x: 116, y: 116 }),
		]
		const placements = layoutMarkerLabels(anchors)
		const centres = anchors
			.map((item) => placements.get(item.id))
			.filter((placement) => placement !== undefined)
			.map((placement, index) => anchors[index].y + placement.dy)
		expect(new Set(centres).size).toBe(centres.length)
	})

	it('drops the labels it cannot place rather than stacking them illegibly', () => {
		// Twelve markers on the same pixel: only a handful of candidate slots exist.
		const anchors = Array.from({ length: 12 }, (_, index) =>
			anchor({ id: `m${index}`, x: 200, y: 200 }),
		)
		const placements = layoutMarkerLabels(anchors)
		expect(placements.size).toBeGreaterThan(0)
		expect(placements.size).toBeLessThan(anchors.length)
	})

	it('serves the highest priority anchor first, so the hovered name keeps its place', () => {
		const anchors = [
			anchor({ id: 'plain', x: 100, y: 100 }),
			anchor({ id: 'hovered', x: 118, y: 100, priority: 1 }),
		]
		const placements = layoutMarkerLabels(anchors)
		expect(placements.get('hovered')?.side).toBe('bottom')
		expect(placements.get('hovered')).toEqual({ dx: 0, dy: 24, side: 'bottom' })
		expect(placements.get('plain')?.side).not.toBe('bottom')
	})

	it('is stable under input reordering (live position updates must not reshuffle labels)', () => {
		const anchors = [
			anchor({ id: 'a', x: 100, y: 100 }),
			anchor({ id: 'b', x: 118, y: 104 }),
			anchor({ id: 'c', x: 140, y: 96 }),
		]
		const first = layoutMarkerLabels(anchors)
		const second = layoutMarkerLabels([anchors[2], anchors[0], anchors[1]])
		expect([...second.entries()].sort()).toEqual([...first.entries()].sort())
	})

	it('avoids extra obstacles such as a collapsed cluster badge', () => {
		const placements = layoutMarkerLabels([anchor({ id: 'a', x: 100, y: 100 })], {
			// A 28px cluster badge sitting right where the default label would go.
			obstacles: [{ x: 100, y: 124, width: 28, height: 28 }],
		})
		expect(placements.get('a')?.side).not.toBe('bottom')
	})

	it('honours a custom badge radius and gap', () => {
		const placements = layoutMarkerLabels([anchor({ id: 'a', x: 0, y: 0 })], {
			badgeRadius: 20,
			gap: 10,
		})
		expect(placements.get('a')).toEqual({ dx: 0, dy: 20 + 10 + 8, side: 'bottom' })
	})

	// « Mesurer »: a name that would cover a marker goes, the value beside it stays.
	it('falls back to the compact width when the whole label finds no room', () => {
		const fenced = [
			anchor({ id: 'm', x: 100, y: 100, width: 120, compactWidth: 30 }),
			...[
				[100, 124],
				[100, 76],
				[150, 100],
				[50, 100],
				[100, 144],
				[100, 56],
				[100, 164],
				[100, 36],
			].map(([x, y], index) => anchor({ id: `n${index}`, x, y, width: 1, height: 1 })),
		]
		const placement = layoutMarkerLabels(fenced, { badgeRadius: 4 }).get('m')
		expect(placement?.compact).toBe(true)
	})

	it('keeps the whole label when it fits', () => {
		const placement = layoutMarkerLabels([
			anchor({ id: 'm', x: 100, y: 100, width: 120, compactWidth: 30 }),
		]).get('m')
		expect(placement?.compact).toBeUndefined()
	})
})
