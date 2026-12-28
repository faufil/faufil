import { describe, expect, it } from 'vitest'

import {
	filterThreadsByQuery,
	formatThreadPreview,
	groupThreadsByNature,
	resolveThreadLabel,
	sumUnreadCount,
	threadNature,
} from './messages-thread-helpers'

const ALL = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}
const TEAM = {
	targetType: 'team' as const,
	targetOrganizationId: null,
	targetTeamId: 'team-1',
	targetAssetId: null,
}
const ASSET = {
	targetType: 'asset' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

describe('threadNature', () => {
	it('maps the operation target to the broadcast nature', () => {
		expect(threadNature({ targetType: 'operation' })).toBe('broadcast')
	})

	it('maps organization/team/asset onto themselves', () => {
		expect(threadNature({ targetType: 'organization' })).toBe('organization')
		expect(threadNature({ targetType: 'team' })).toBe('team')
		expect(threadNature({ targetType: 'asset' })).toBe('asset')
	})
})

describe('groupThreadsByNature', () => {
	it('groups threads under their nature, ordered Diffusion/Organisations/Équipes/Moyens', () => {
		const threads = [
			{ targetType: 'asset' as const, id: 'a1' },
			{ targetType: 'operation' as const, id: 'all' },
			{ targetType: 'team' as const, id: 't1' },
			{ targetType: 'organization' as const, id: 'o1' },
			{ targetType: 'asset' as const, id: 'a2' },
		]
		expect(groupThreadsByNature(threads)).toEqual([
			{ nature: 'broadcast', threads: [threads[1]] },
			{ nature: 'organization', threads: [threads[3]] },
			{ nature: 'team', threads: [threads[2]] },
			{ nature: 'asset', threads: [threads[0], threads[4]] },
		])
	})

	it('omits a nature entirely when it has no threads (e.g. no Organization fil in a mono-Organization Operation)', () => {
		const threads = [{ targetType: 'operation' as const, id: 'all' }]
		expect(groupThreadsByNature(threads).map((g) => g.nature)).toEqual(['broadcast'])
	})

	it('returns an empty array for an empty thread list', () => {
		expect(groupThreadsByNature([])).toEqual([])
	})
})

describe('sumUnreadCount', () => {
	it('sums unreadCount across every thread', () => {
		expect(sumUnreadCount([{ unreadCount: 2 }, { unreadCount: 0 }, { unreadCount: 3 }])).toBe(5)
	})

	it('is 0 for an empty list', () => {
		expect(sumUnreadCount([])).toBe(0)
	})
})

describe('filterThreadsByQuery', () => {
	const threads = [
		{ label: 'Alpha 2', lastMessage: { text: 'RAS secteur nord' } },
		{ label: 'Équipe Lyon 3', lastMessage: { text: 'On part au poste' } },
		{ label: 'Tous', lastMessage: null },
	]

	it('returns every thread on a blank query', () => {
		expect(filterThreadsByQuery(threads, '')).toEqual(threads)
		expect(filterThreadsByQuery(threads, '   ')).toEqual(threads)
	})

	it('matches case-insensitively against the label', () => {
		expect(filterThreadsByQuery(threads, 'alpha')).toEqual([threads[0]])
	})

	it("matches against the last message's text", () => {
		expect(filterThreadsByQuery(threads, 'poste')).toEqual([threads[1]])
	})

	it('a thread with no last message is never matched by a non-blank query', () => {
		expect(filterThreadsByQuery(threads, 'tous')).toEqual([threads[2]])
		expect(filterThreadsByQuery(threads, 'xyz')).toEqual([])
	})
})

describe('formatThreadPreview', () => {
	it('returns null when there is no last message yet', () => {
		expect(formatThreadPreview(null, 'me', 'Vous')).toBeNull()
	})

	it("prefixes with 'Vous' when the caller is the last message's own author", () => {
		expect(
			formatThreadPreview({ authorId: 'me', authorName: 'Claire Roux', text: 'RAS' }, 'me', 'Vous'),
		).toBe('Vous : RAS')
	})

	it("prefixes with the author's name otherwise", () => {
		expect(
			formatThreadPreview({ authorId: 'u2', authorName: 'Mike', text: 'RAS' }, 'me', 'Vous'),
		).toBe('Mike : RAS')
	})

	it('falls back to the bare text when the author has no resolvable name', () => {
		expect(
			formatThreadPreview({ authorId: null, authorName: null, text: 'RAS' }, 'me', 'Vous'),
		).toBe('RAS')
	})
})

describe('resolveThreadLabel', () => {
	const threads = [{ ...TEAM, label: 'Équipe Lyon 3' }]

	it('returns the all-label for the operation target', () => {
		expect(resolveThreadLabel('Tous', ALL, threads)).toBe('Tous')
	})

	it("returns the matching thread's own label", () => {
		expect(resolveThreadLabel('Tous', TEAM, threads)).toBe('Équipe Lyon 3')
	})

	it('returns an empty string when the thread can no longer be resolved', () => {
		expect(resolveThreadLabel('Tous', ASSET, threads)).toBe('')
	})
})
