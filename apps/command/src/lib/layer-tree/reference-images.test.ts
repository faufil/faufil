import { describe, expect, it } from 'vitest'

import { sampleTree, source } from './fixtures'
import { visibleReferenceImages } from './reference-images'

const corners: [number, number][] = [
	[4.9, 45.82],
	[4.98, 45.82],
	[4.98, 45.78],
	[4.9, 45.78],
]

function treeWithImages() {
	const tree = sampleTree()
	tree.sources = [
		...tree.sources,
		{ ...source('img', 'B', 'Plan'), kind: 'image', imageCorners: corners, defaultOpacity: 55 },
		{ ...source('bare', null, 'Sans coins'), kind: 'image' },
	]
	return tree
}

describe('visibleReferenceImages', () => {
	it('draws a placed image at its corners, never a tiles Source or an image without corners', () => {
		expect(visibleReferenceImages(treeWithImages(), {}, {}, null)).toEqual([
			{ id: 'img', corners, opacity: 55 },
		])
	})

	it('follows the boxes of the tree, and the local opacity', () => {
		expect(visibleReferenceImages(treeWithImages(), { B: false }, {}, null)).toEqual([])
		expect(visibleReferenceImages(treeWithImages(), {}, { img: 30 }, null)[0]?.opacity).toBe(30)
	})

	it('leaves out the image being placed again: the placement draws it', () => {
		expect(visibleReferenceImages(treeWithImages(), {}, {}, 'img')).toEqual([])
	})
})
