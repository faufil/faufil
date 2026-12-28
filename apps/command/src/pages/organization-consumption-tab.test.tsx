import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('./organization-detail-page', () => ({
	useOrganizationTab: () => ({ organizationId: 'org-1', organization: { myRole: 'MEMBER' } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { OrganizationConsumptionTab } = await import('./organization-consumption-tab')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

// Opened by its address, Consommation says who it is for instead of « Page introuvable ».
describe('Consommation opened by a Membre', () => {
	it('says the page is for Admins', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<OrganizationConsumptionTab />
			</I18nextProvider>,
		)
		expect(screen.getByText('Accès réservé aux Admins')).toBeTruthy()
		expect(screen.queryByText('Page introuvable')).toBeNull()
	})
})
