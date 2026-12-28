import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { FieldAppInstallLink } from './field-app-install-link'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

// A coordinator must be able to transmit field.faufil.org/install
// without leaving the Organization Members panel / Operation Join Link
// surface: copy-to-clipboard and an on-demand QR code.
describe('FieldAppInstallLink', () => {
	it('copies the install URL to the clipboard and confirms it', async () => {
		// `userEvent.setup()` installs its own Clipboard stub on `navigator.clipboard`
		// (for its own copy/paste helpers) — defining ours before that call is
		// silently overwritten, so this has to run after.
		const user = userEvent.setup()
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText },
			configurable: true,
		})
		render(withI18n(<FieldAppInstallLink />))

		await user.click(screen.getByRole('button', { name: 'Copier le lien' }))

		expect(writeText).toHaveBeenCalledWith('https://field.faufil.org/install')
		expect(await screen.findByRole('button', { name: 'Lien copié' })).toBeTruthy()
	})

	it('shows a QR code for the install URL on demand', async () => {
		const user = userEvent.setup()
		render(withI18n(<FieldAppInstallLink />))

		expect(screen.queryByAltText("QR code du lien d'installation")).toBeNull()

		await user.click(screen.getByRole('button', { name: 'Afficher le QR code' }))

		await waitFor(() => expect(screen.getByAltText("QR code du lien d'installation")).toBeTruthy())
	})
})
