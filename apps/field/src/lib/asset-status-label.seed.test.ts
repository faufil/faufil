import { createI18nInstance } from '@faufil/i18n'

import { resolveAssetStatusLabel } from './asset-status-label'
import { ASSET_STATUS_CODE_ORDER } from './status-drawer-logic'

// An English phone showed the five statuses in French: a row still carrying the
// French seed wording is read as "not customized", like migration 0042 did.
const SEEDED = {
	available: 'Disponible',
	en_route: 'En route',
	active: 'Actif',
	unavailable: 'Indisponible',
	out_of_service: 'Hors service',
} as const

describe('resolveAssetStatusLabel, French seed wording', () => {
	const i18n = createI18nInstance('en')
	const t = (key: string) => i18n.t(key)

	it('shows the five statuses in English, whether the label is null or the French seed', () => {
		const english = ['Available', 'En route', 'Active', 'Unavailable', 'Out of service']
		const fromSeed = ASSET_STATUS_CODE_ORDER.map((code) =>
			resolveAssetStatusLabel(t, { code, label: SEEDED[code] }),
		)
		const fromNull = ASSET_STATUS_CODE_ORDER.map((code) =>
			resolveAssetStatusLabel(t, { code, label: null }),
		)
		expect(fromSeed).toEqual(english)
		expect(fromNull).toEqual(english)
	})

	it('keeps the name of a status the Organization renamed', () => {
		expect(resolveAssetStatusLabel(t, { code: 'available', label: 'En rando' })).toBe('En rando')
	})
})
