import { describe, expect, it } from 'vitest'

import { sampleTree } from './fixtures'
import { ancestorLayerIds, buildLayerRows } from './tree'

const ids = (rows: ReturnType<typeof buildLayerRows>) => rows.map((r) => r.id)

describe('buildLayerRows', () => {
	it('shows only the roots (and the root sources) when nothing is expanded', () => {
		expect(ids(buildLayerRows(sampleTree(), { expandedIds: new Set() }))).toEqual(['A', 'B', 's0'])
	})

	it('lists sub-layers, then objects, then sources under an expanded layer', () => {
		const rows = buildLayerRows(sampleTree(), { expandedIds: new Set(['A', 'A1', 'B']) })
		expect(ids(rows)).toEqual(['A', 'A1', 'f1', 'f2', 'A2', 'f3', 'B', 's1', 's0'])
		expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 2, 1, 1, 0, 1, 0])
	})

	it('counts objects and sources of the whole subtree', () => {
		const rows = buildLayerRows(sampleTree(), { expandedIds: new Set() })
		expect(rows.find((r) => r.id === 'A')).toMatchObject({ count: 3, expandable: true })
		expect(rows.find((r) => r.id === 'B')).toMatchObject({ count: 1 })
	})

	it('searches by name, ignoring case and accents, and opens the path to each hit', () => {
		const rows = buildLayerRows(sampleTree(), { expandedIds: new Set(), query: 'acces' })
		expect(ids(rows)).toEqual(['A', 'A2'])
		const byObject = buildLayerRows(sampleTree(), { expandedIds: new Set(), query: 'ouest' })
		expect(ids(byObject)).toEqual(['A', 'A1', 'f1'])
	})

	it('shows everything a matching layer holds', () => {
		const rows = buildLayerRows(sampleTree(), { expandedIds: new Set(), query: 'secteurs' })
		expect(ids(rows)).toEqual(['A', 'A1', 'f1', 'f2'])
	})
})

describe('ancestorLayerIds', () => {
	it('returns the path from the root to the parent of an object', () => {
		expect(ancestorLayerIds(sampleTree(), 'f1')).toEqual(['A', 'A1'])
		expect(ancestorLayerIds(sampleTree(), 'A2')).toEqual(['A'])
		expect(ancestorLayerIds(sampleTree(), 'A')).toEqual([])
	})
})
