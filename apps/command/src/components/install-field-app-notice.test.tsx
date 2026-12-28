import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { InstallFieldAppNotice } from './install-field-app-notice'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

// invitation-page.tsx (Operation) renders the `prominent` variant,
// organization-invitation-page.tsx renders `subtle`; both must say "version
// de test" (never a general-availability claim) and point at the same
// buildFieldAppInstallUrl() link the rest of the app already uses.
describe('InstallFieldAppNotice', () => {
	it('shows the full copy/QR affordance and beta wording for the prominent variant', () => {
		render(withI18n(<InstallFieldAppNotice variant="prominent" />))

		expect(screen.getByText("Installez l'App Terrain")).toBeTruthy()
		expect(screen.getByText(/version de test/)).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Copier le lien' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Afficher le QR code' })).toBeTruthy()
	})

	it('shows a single inline link and beta wording for the subtle variant', () => {
		render(withI18n(<InstallFieldAppNotice variant="subtle" />))

		expect(screen.getByText(/version de test/)).toBeTruthy()
		const link = screen.getByRole('link', { name: "Installer l'App Terrain" })
		expect(link.getAttribute('href')).toBe('https://field.faufil.org/install')
		expect(screen.queryByRole('button', { name: 'Copier le lien' })).toBeNull()
	})
})
