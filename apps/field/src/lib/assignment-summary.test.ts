import { createI18nInstance } from '@faufil/i18n'

import { buildAssignmentSecondLine, buildCrewWithSelfLine } from './assignment-summary'

describe('Moi card lines', () => {
	const i18n = createI18nInstance('fr')
	const t = i18n.t.bind(i18n)
	beforeAll(async () => {
		if (i18n.isInitialized) return
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	})

	it('puts the Asset Type, then the team name as is, never « Équipe Équipe 1 »', () => {
		expect(buildAssignmentSecondLine({ t, teamName: 'Équipe 1', typeLabel: 'Piéton' })).toBe(
			'Piéton · Équipe 1',
		)
	})

	it('falls back to the bare Asset Type when the Moyen has no team', () => {
		expect(buildAssignmentSecondLine({ t, teamName: null, typeLabel: 'Ambulance' })).toBe(
			'Ambulance',
		)
	})

	it('has no crew line when alone on board', () => {
		expect(buildCrewWithSelfLine(t, [])).toBeNull()
	})

	it.each([
		[['Joël Grange'], 'Vous et Joël Grange'],
		[['Joël Grange', 'Rose Amblard'], 'Vous, Joël Grange et Rose Amblard'],
		[['A B', 'C D', 'E F', 'G H'], 'Vous, A B, C D, E F et G H'],
	])('names the crew %j after « Vous »', (others, expected) => {
		expect(buildCrewWithSelfLine(t, others)).toBe(expected)
	})
})
