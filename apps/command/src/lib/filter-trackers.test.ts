import { describe, expect, it } from 'vitest'

import { filterTrackers } from './filter-trackers'

const rows = [
	{ organizationId: 'o1', operationId: 'p1', tier: 'silent' as const },
	{ organizationId: 'o1', operationId: 'p2', tier: 'warning' as const },
	{ organizationId: 'o2', operationId: 'p3', tier: 'fresh' as const },
	{ organizationId: 'o1', operationId: 'p1', tier: 'fresh' as const },
]

describe('filterTrackers', () => {
	it('counts each state within the Organisation and Opération filters', () => {
		const result = filterTrackers(rows, { organizationId: 'o1' })
		expect(result.total).toBe(3)
		expect(result.counts).toEqual({ silent: 1, warning: 1, fresh: 1 })
		expect(result.rows).toHaveLength(3)
	})

	it('keeps only the chosen state, in the server order', () => {
		const result = filterTrackers(rows, { tier: 'fresh' })
		expect(result.rows).toEqual([rows[2], rows[3]])
		expect(result.counts.fresh).toBe(2)
		expect(filterTrackers(rows, { operationId: 'p1', tier: 'silent' }).rows).toEqual([rows[0]])
	})
})
