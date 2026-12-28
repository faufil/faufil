import { createI18nInstance } from '@faufil/i18n'

import { groupByTeamThenAsset, teamHeaderLabel } from './team-roster'

function rosterRow(overrides: Partial<Record<string, unknown>> = {}) {
	return {
		id: 'assignment-1',
		operationId: 'op-1',
		userId: 'user-other',
		assetId: 'asset-1',
		startedAt: new Date().toISOString(),
		endedAt: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		userName: 'Alex',
		userImage: null,
		userEmail: 'alex@example.test',
		assetName: 'Ambulance 1',
		assetTypeName: 'Ambulance',
		assetTypeIcon: 'Ambulance',
		teamName: 'Alpha',
		statusLabel: 'Disponible',
		statusColor: '#22c55e',
		hasPosition: true,
		...overrides,
	} as never
}

describe('groupByTeamThenAsset', () => {
	it('groups rows by team then by asset, deduping crew members onto their shared Asset', () => {
		const teams = groupByTeamThenAsset(
			[
				rosterRow({ userId: 'user-me', userName: 'Moi', assetId: 'asset-1', teamName: 'Alpha' }),
				rosterRow({
					userId: 'user-other',
					userName: 'Alex',
					assetId: 'asset-1',
					teamName: 'Alpha',
				}),
			],
			'user-me',
		)

		expect(teams).toHaveLength(1)
		expect(teams[0].assets).toHaveLength(1)
		expect(teams[0].assets[0].crew.map((c) => c.userId)).toEqual(['user-me', 'user-other'])
	})

	it("carries each crew member's photo", () => {
		const photo = 'https://api.faufil.app/api/uploads/files/photo.webp'
		const teams = groupByTeamThenAsset([rosterRow({ userImage: photo })], 'user-me')
		expect(teams[0].assets[0].crew[0].userImage).toBe(photo)
	})

	// An anonymized row (`userId: null`) has nobody to add to the crew, but
	// still contributes its Asset/Team shape.
	it("keeps an anonymized row's Asset without adding it to the crew", () => {
		const teams = groupByTeamThenAsset([rosterRow({ userId: null })], 'user-me')

		expect(teams[0].assets[0].crew).toHaveLength(0)
	})

	it("flags a team/asset as 'mine' only when the current user is actually in its crew", () => {
		const teams = groupByTeamThenAsset(
			[rosterRow({ userId: 'user-me', assetId: 'asset-1', teamName: 'Alpha' })],
			'user-me',
		)

		expect(teams[0].isMine).toBe(true)
		expect(teams[0].assets[0].isMine).toBe(true)
	})
})

describe('teamHeaderLabel', () => {
	const i18n = createI18nInstance('fr')
	beforeAll(async () => {
		if (i18n.isInitialized) return
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	})
	const t = i18n.t.bind(i18n)

	it("uses « Votre équipe » for the caller's own Team", () => {
		expect(teamHeaderLabel(t, { teamName: 'Alpha', isMine: true, assets: [] })).toBe('Votre équipe')
	})

	it('uses the Team name as is, never « Équipe Équipe 1 »', () => {
		expect(teamHeaderLabel(t, { teamName: 'Équipe 1', isMine: false, assets: [] })).toBe('Équipe 1')
	})

	it('falls back to « Sans équipe » when there is no Team, even for the caller', () => {
		expect(teamHeaderLabel(t, { teamName: null, isMine: true, assets: [] })).toBe('Sans équipe')
	})
})
