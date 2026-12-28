import { describe, expect, it } from 'vitest'

import { groupMessagesForTranscript, resolveGroupHeaderLabel } from './messages-transcript-helpers'

const formatDayLabel = (date: Date) => date.toISOString().slice(0, 10)

function msg(id: string, authorId: string | null, isDescending: boolean, createdAt: string) {
	return { id, authorId, isDescending, createdAt }
}

describe('groupMessagesForTranscript', () => {
	it('returns nothing for an empty list', () => {
		expect(groupMessagesForTranscript([], formatDayLabel)).toEqual([])
	})

	it('opens one day divider and one group for a single message', () => {
		const result = groupMessagesForTranscript(
			[msg('m1', 'u1', false, '2026-08-30T10:00:00.000Z')],
			formatDayLabel,
		)
		expect(result).toEqual([
			{ kind: 'day', key: '2026-08-30', label: '2026-08-30' },
			{
				kind: 'group',
				authorKey: 'u1',
				fromField: true,
				messages: [expect.objectContaining({ id: 'm1' })],
			},
		])
	})

	it('groups consecutive messages from the same author under one group', () => {
		const result = groupMessagesForTranscript(
			[
				msg('m1', 'u1', false, '2026-08-30T10:00:00.000Z'),
				msg('m2', 'u1', false, '2026-08-30T10:01:00.000Z'),
			],
			formatDayLabel,
		)
		const groups = result.filter((item) => item.kind === 'group')
		expect(groups).toHaveLength(1)
		expect(groups[0]).toMatchObject({ messages: [expect.anything(), expect.anything()] })
	})

	it('starts a new group when the author changes, even on the same day', () => {
		const result = groupMessagesForTranscript(
			[
				msg('m1', 'u1', false, '2026-08-30T10:00:00.000Z'),
				msg('m2', 'u2', false, '2026-08-30T10:01:00.000Z'),
			],
			formatDayLabel,
		)
		expect(result.filter((item) => item.kind === 'group')).toHaveLength(2)
	})

	it('a day boundary always breaks a group, even for the same author', () => {
		// Local Date constructors (not ISO/UTC strings): dayKey groups by the
		// *local* calendar day, so this must cross a local midnight regardless of
		// the test runner's own timezone.
		const result = groupMessagesForTranscript(
			[
				{ id: 'm1', authorId: 'u1', isDescending: false, createdAt: new Date(2026, 7, 30, 23, 59) },
				{ id: 'm2', authorId: 'u1', isDescending: false, createdAt: new Date(2026, 7, 31, 0, 1) },
			],
			formatDayLabel,
		)
		expect(result.map((item) => item.kind)).toEqual(['day', 'group', 'day', 'group'])
	})

	it('carries isFromField (!isDescending) on the group, uniform within it', () => {
		const result = groupMessagesForTranscript(
			[msg('m1', null, true, '2026-08-30T10:00:00.000Z')],
			formatDayLabel,
		)
		const group = result.find((item) => item.kind === 'group')
		expect(group).toMatchObject({ fromField: false })
	})

	it('treats a null authorId as its own stable group key', () => {
		const result = groupMessagesForTranscript(
			[
				msg('m1', null, false, '2026-08-30T10:00:00.000Z'),
				msg('m2', null, false, '2026-08-30T10:01:00.000Z'),
			],
			formatDayLabel,
		)
		expect(result.filter((item) => item.kind === 'group')).toHaveLength(1)
	})
})

describe('resolveGroupHeaderLabel (name and Moyen as two distinct pieces, not one string)', () => {
	const assetNameById = new Map([['asset-1', 'Alpha 2']])

	it("shows 'Vous' for a pending (always self-authored) group", () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: true,
					authorId: null,
					authorName: null,
					authorAssetId: null,
					fromField: false,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Vous', assetName: null })
	})

	it("shows 'Vous' when the caller is the group's own author", () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'me',
					authorName: 'Claire Roux',
					authorAssetId: null,
					fromField: false,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Vous', assetName: null })
	})

	it("shows the author's own name otherwise", () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'u2',
					authorName: 'Mike',
					authorAssetId: null,
					fromField: false,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Mike', assetName: null })
	})

	it('returns the Moyen the author wrote from as its own piece, for a field-authored group', () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'u2',
					authorName: 'Mike',
					authorAssetId: 'asset-1',
					fromField: true,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Mike', assetName: 'Alpha 2' })
	})

	it('never returns a Moyen for a PC-side group, even if authorAssetId were somehow set', () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'u2',
					authorName: 'Mike',
					authorAssetId: 'asset-1',
					fromField: false,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Mike', assetName: null })
	})

	it('falls back to no Moyen when it cannot be resolved', () => {
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'u2',
					authorName: 'Mike',
					authorAssetId: 'asset-unknown',
					fromField: true,
				},
				'me',
				assetNameById,
				'Vous',
			),
		).toEqual({ name: 'Mike', assetName: null })
	})

	// The bug this whole reshape fixes: a Moyen named after its sole
	// crew member used to render "Mike · Mike".
	it('drops the Moyen when it equals the author name (case/edge-space insensitive)', () => {
		const sameNameAssets = new Map([['asset-1', 'mike ']])
		expect(
			resolveGroupHeaderLabel(
				{
					isPending: false,
					authorId: 'u2',
					authorName: 'Mike',
					authorAssetId: 'asset-1',
					fromField: true,
				},
				'me',
				sameNameAssets,
				'Vous',
			),
		).toEqual({ name: 'Mike', assetName: null })
	})
})
