import { describe, expect, it } from 'vitest'

import { filterTrackers } from './filter-trackers'
import { groupTrackersByOperation, matchesTrackerSearch } from './group-trackers'

type Tier = 'silent' | 'warning' | 'fresh'

function row(operationId: string, operationName: string, tier: Tier, trackerName: string | null) {
	return {
		operationId,
		operationName,
		organizationId: `org-${operationId}`,
		organizationName: `Organisation ${operationName}`,
		organizationTag: 'ORG',
		organizationLogoUrl: null,
		assetId: `asset-${trackerName}`,
		userId: trackerName,
		trackerName,
		trackerEmail: trackerName ? `${trackerName.toLowerCase()}@exemple.org` : null,
		tier,
	}
}

describe('groupTrackersByOperation', () => {
	it('puts the Operations with the most Trackers without a position first, then by name', () => {
		const groups = groupTrackersByOperation([
			row('trail', 'Trail', 'fresh', 'Mila'),
			row('veille', 'Veille', 'silent', 'Joël'),
			row('course', 'Course', 'fresh', 'Gaël'),
			row('veille', 'Veille', 'fresh', 'Claire'),
			row('trail', 'Trail', 'silent', 'Olivier'),
			row('trail', 'Trail', 'silent', 'Bastien'),
		])
		expect(groups.map((g) => [g.operationName, g.silent, g.rows.length])).toEqual([
			['Trail', 2, 3],
			['Veille', 1, 2],
			['Course', 0, 1],
		])
		expect(groups[0]?.organization).toEqual({
			id: 'org-trail',
			name: 'Organisation Trail',
			tag: 'ORG',
			logoUrl: null,
		})
	})

	it('orders a group without a position, late, then up to date, keeping the server order', () => {
		const [group] = groupTrackersByOperation([
			row('p', 'P', 'fresh', 'A'),
			row('p', 'P', 'silent', 'B'),
			row('p', 'P', 'warning', 'C'),
			row('p', 'P', 'silent', 'D'),
		])
		expect(group?.rows.map((r) => r.trackerName)).toEqual(['B', 'D', 'C', 'A'])
	})

	it('keeps two Operations of the same name apart', () => {
		const groups = groupTrackersByOperation([
			row('b', 'Trail', 'fresh', 'A'),
			row('a', 'Trail', 'fresh', 'B'),
			row('b', 'Trail', 'fresh', 'C'),
		])
		expect(groups.map((g) => [g.operationId, g.rows.length])).toEqual([
			['a', 1],
			['b', 2],
		])
	})

	it('counts a Tracker without a user that is up to date, not as without a position', () => {
		const [group] = groupTrackersByOperation([row('p', 'P', 'fresh', null)])
		expect(group?.silent).toBe(0)
		expect(group?.rows).toHaveLength(1)
	})

	it('has no group when no Operation is open', () => {
		expect(groupTrackersByOperation([])).toEqual([])
	})

	it('drops a group the État filter leaves empty', () => {
		const rows = [row('a', 'A', 'fresh', 'X'), row('b', 'B', 'silent', 'Y')]
		const groups = groupTrackersByOperation(filterTrackers(rows, { tier: 'silent' }).rows)
		expect(groups.map((g) => g.operationId)).toEqual(['b'])
	})
})

describe('matchesTrackerSearch', () => {
	it('finds a part of the name or of the e-mail, whatever the case', () => {
		const mila = row('p', 'P', 'fresh', 'Mila')
		expect(matchesTrackerSearch(mila, 'MIL')).toBe(true)
		expect(matchesTrackerSearch(mila, '@exemple')).toBe(true)
		expect(matchesTrackerSearch(mila, 'joël')).toBe(false)
		expect(matchesTrackerSearch(row('p', 'P', 'fresh', null), 'x')).toBe(false)
		expect(matchesTrackerSearch(mila, '  ')).toBe(true)
	})

	it('narrows the État counts as well', () => {
		const rows = [row('p', 'P', 'fresh', 'Mila'), row('p', 'P', 'silent', 'Joël')]
		const result = filterTrackers(
			rows.filter((r) => matchesTrackerSearch(r, 'mila')),
			{},
		)
		expect(result.total).toBe(1)
		expect(result.counts).toEqual({ silent: 0, warning: 0, fresh: 1 })
	})
})
