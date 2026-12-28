import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'
import { visibleReferenceLayers } from './reference-layers'

describe('visibleReferenceLayers', () => {
	it('draws every tiles Source whose box and ancestors are checked', () => {
		const ids = (overrides: Record<string, boolean>) =>
			visibleReferenceLayers(sampleTree(), overrides, {}).map((layer) => layer.id)
		expect(ids({})).toEqual(['s1', 's0'])
		expect(ids({ s0: false })).toEqual(['s1'])
	})

	it('unchecking the parent Calque hides its Sources, and checking it back restores them', () => {
		const ids = (overrides: Record<string, boolean>) =>
			visibleReferenceLayers(sampleTree(), overrides, {}).map((layer) => layer.id)
		expect(ids({ B: false })).toEqual(['s0'])
		expect(ids({})).toContain('s1')
	})

	it('ignores the old active-layers preference: only the tree decides', () => {
		const tree = sampleTree()
		tree.sources[0] = { ...tree.sources[0], defaultVisible: false }
		expect(visibleReferenceLayers(tree, {}, {}).map((layer) => layer.id)).toEqual(['s0'])
		expect(visibleReferenceLayers(tree, { s1: true }, {}).map((layer) => layer.id)).toEqual([
			's1',
			's0',
		])
	})

	it('uses the local opacity, else the Source default', () => {
		const rows = visibleReferenceLayers(sampleTree(), {}, { s1: 40 })
		expect(rows.find((row) => row.id === 's1')?.opacity).toBe(40)
		expect(rows.find((row) => row.id === 's0')?.opacity).toBe(100)
	})
})
