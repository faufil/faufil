import { createI18nInstance } from '@faufil/i18n'
import { cleanup, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PublicLinksSection } from './public-links-section'

vi.mock('./dialogs', () => ({
	PublicLinkCreateGate: () => null,
	ActivePublicLinkRow: () => null,
}))

afterEach(cleanup)

async function renderSection(lang: 'fr' | 'en') {
	const i18n = createI18nInstance(lang)
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	render(
		<I18nextProvider i18n={i18n}>
			<PublicLinksSection
				operationId="op-1"
				operationIsTraining
				isOperationAdmin
				publicLinks={[]}
			/>
		</I18nextProvider>,
	)
}

// The badge names the Operation type the way the rest of the app does.
describe('PublicLinksSection', () => {
	it('labels the section with the Training type name in French', async () => {
		await renderSection('fr')
		expect(screen.getByText('Entraînement')).toBeTruthy()
		expect(screen.queryByText('Exercice')).toBeNull()
	})

	it('labels the section with the Training type name in English', async () => {
		await renderSection('en')
		expect(screen.getByText('Training')).toBeTruthy()
		expect(screen.queryByText('Exercise')).toBeNull()
	})
})
