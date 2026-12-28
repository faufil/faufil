import { describe, expect, it } from 'vitest'

import { assetStatusJournalLabel } from './asset-status-journal-label'

// The Journal is written in French on the server; an uncustomized status
// (label null) must not leak its technical code ("Drone → unavailable").
describe('assetStatusJournalLabel', () => {
	it('writes the French default name of an uncustomized status', () => {
		expect(assetStatusJournalLabel({ label: null, code: 'unavailable' })).toBe('Indisponible')
		expect(assetStatusJournalLabel({ label: null, code: 'available' })).toBe('Disponible')
		expect(assetStatusJournalLabel({ label: null, code: 'en_route' })).toBe('En route')
		expect(assetStatusJournalLabel({ label: null, code: 'active' })).toBe('Actif')
		expect(assetStatusJournalLabel({ label: null, code: 'out_of_service' })).toBe('Hors service')
	})

	it('keeps a customized label as written', () => {
		expect(assetStatusJournalLabel({ label: 'En rando', code: 'en_route' })).toBe('En rando')
		expect(assetStatusJournalLabel({ label: 'Au repos', code: null })).toBe('Au repos')
	})

	it('falls back to an empty string when nothing is known', () => {
		expect(assetStatusJournalLabel({ label: null, code: null })).toBe('')
		expect(assetStatusJournalLabel(undefined)).toBe('')
	})
})
