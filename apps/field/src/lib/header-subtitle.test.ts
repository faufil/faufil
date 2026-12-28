import { createI18nInstance } from '@faufil/i18n'

import { resolveHeaderSubtitle } from './header-subtitle'

describe('resolveHeaderSubtitle', () => {
	const i18n = createI18nInstance('fr')
	beforeAll(async () => {
		if (i18n.isInitialized) return
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	})
	const t = i18n.t.bind(i18n)

	it('shows no subtitle on the "Moi" tab: the card below already names the Team', () => {
		expect(resolveHeaderSubtitle({ t, activeTab: 'Me', operationRole: 'ACTEUR' })).toBeUndefined()
	})

	it("shows the caller's Operation Role label on every other tab", () => {
		expect(resolveHeaderSubtitle({ t, activeTab: 'Map', operationRole: 'ACTEUR' })).toBe(
			t('common.role.ACTEUR'),
		)
	})

	it('is omitted (undefined) on other tabs while the role query has not answered yet', () => {
		expect(resolveHeaderSubtitle({ t, activeTab: 'Map', operationRole: undefined })).toBeUndefined()
	})
})
