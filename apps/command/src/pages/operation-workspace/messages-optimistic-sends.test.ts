import { describe, expect, it } from 'vitest'

import { type PendingSend, buildTranscriptSource } from './messages-optimistic-sends'

const ALL = {
	targetType: 'operation' as const,
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: null,
}

describe('buildTranscriptSource', () => {
	const target = ALL
	const row = (id: string, createdAt: string) => ({
		id,
		authorId: 'u1',
		isDescending: true,
		createdAt,
	})
	const pending = (
		localId: string,
		createdAt: string,
		status: PendingSend['status'] = 'sending',
	) => ({
		localId,
		target,
		text: 'en cours',
		urgent: false,
		quote: null,
		files: [],
		uploadedIds: [],
		progress: null,
		createdAt,
		status,
	})

	it('returns the sent messages alone when there is nothing pending', () => {
		const result = buildTranscriptSource([row('m1', '2026-08-30T10:00:00.000Z')], [], 'me')
		expect(result).toEqual([expect.objectContaining({ kind: 'sent', id: 'm1' })])
	})

	it('interleaves a pending send at its own place in time order', () => {
		const result = buildTranscriptSource(
			[row('m1', '2026-08-30T10:00:00.000Z'), row('m2', '2026-08-30T10:10:00.000Z')],
			[pending('p1', '2026-08-30T10:05:00.000Z')],
			'me',
		)
		expect(result.map((item) => item.id)).toEqual(['m1', 'p1', 'm2'])
	})

	it('attributes a pending send to the caller, always descending', () => {
		const result = buildTranscriptSource([], [pending('p1', '2026-08-30T10:00:00.000Z')], 'me')
		expect(result[0]).toMatchObject({ kind: 'pending', authorId: 'me', isDescending: true })
	})

	it('falls back to a null authorId for a pending send when the caller is unresolved', () => {
		const result = buildTranscriptSource([], [pending('p1', '2026-08-30T10:00:00.000Z')], undefined)
		expect(result[0]).toMatchObject({ authorId: null })
	})
})
