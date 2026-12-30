import { describe, expect, it } from 'vitest'

import { NAME_REMOVED, removeNamesFromEntry, replaceWholeNames } from './history-retention-names'

describe('replaceWholeNames', () => {
	it('replaces a whole word only: « Jean » leaves « Jeanne »', () => {
		expect(replaceWholeNames('Jean → VSAV 1, Jeanne → VSAV 2', ['Jean'], NAME_REMOVED)).toBe(
			'Nom retiré → VSAV 1, Jeanne → VSAV 2',
		)
	})

	it('replaces both when both are linked to the Operation', () => {
		expect(replaceWholeNames('Jean et Jeanne', ['Jean', 'Jeanne'], NAME_REMOVED)).toBe(
			'Nom retiré et Nom retiré',
		)
	})

	it('handles accents and regex characters in a name', () => {
		expect(
			replaceWholeNames(
				'Élodie (C.) retirée par Zoë-Ann',
				['Élodie (C.)', 'Zoë-Ann'],
				NAME_REMOVED,
			),
		).toBe('Nom retiré retirée par Nom retiré')
	})

	it('replaces an e-mail before the name it contains', () => {
		expect(replaceWholeNames('jean@x.fr est entré', ['jean', 'jean@x.fr'], NAME_REMOVED)).toBe(
			'Nom retiré est entré',
		)
	})

	it('leaves the text alone with no name', () => {
		expect(replaceWholeNames('Rien', [], NAME_REMOVED)).toBe('Rien')
	})
})

describe('removeNamesFromEntry', () => {
	it('keeps the text of a Message entry and replaces only its author', () => {
		const entry = { content: 'Jean: Jean est blessé', targetLabel: null, targetType: 'message' }
		expect(removeNamesFromEntry(entry, ['Jean'])).toEqual({
			content: 'Nom retiré: Jean est blessé',
			targetLabel: null,
		})
	})

	it('replaces every name in another entry, label included', () => {
		const entry = { content: 'Jean → VSAV 1', targetLabel: 'Jean', targetType: 'asset' }
		expect(removeNamesFromEntry(entry, ['Jean'])).toEqual({
			content: 'Nom retiré → VSAV 1',
			targetLabel: 'Nom retiré',
		})
	})

	it('returns null when nothing changes', () => {
		const entry = { content: 'Zone créée', targetLabel: 'Secteur', targetType: 'zone' }
		expect(removeNamesFromEntry(entry, ['Jean'])).toBeNull()
	})
})
