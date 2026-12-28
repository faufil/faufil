import { describe, expect, it } from 'vitest'

import { filterOrganizations } from './filter-organizations'

const rows = [
	{ name: 'Secours du Val', tag: 'SDV', tier: 'PAID' as const },
	{ name: 'Ligue Nature Alpes', tag: 'LNA', tier: 'FREE' as const },
	{ name: 'Atelier Été', tag: 'ATEL', tier: 'TRIAL' as const },
]

describe('filterOrganizations', () => {
	it('matches the name or the tag, without case or accents', () => {
		expect(filterOrganizations(rows, 'ete', undefined).rows.map((row) => row.tag)).toEqual(['ATEL'])
		expect(filterOrganizations(rows, 'lna', undefined).rows.map((row) => row.tag)).toEqual(['LNA'])
	})

	it('counts each Palier among the search results, then narrows to the chosen one', () => {
		const result = filterOrganizations(rows, 'a', 'FREE')
		expect(result.total).toBe(3)
		expect(result.counts).toEqual({ TRIAL: 1, FREE: 1, PAID: 1 })
		expect(result.rows.map((row) => row.tag)).toEqual(['LNA'])
	})
})
