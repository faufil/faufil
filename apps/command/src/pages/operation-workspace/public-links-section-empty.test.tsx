import { createI18nInstance } from '@faufil/i18n'
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import { PublicLinksSection } from './public-links-section'

vi.mock('./dialogs', () => ({
	PublicLinkCreateGate: () => null,
	ActivePublicLinkRow: () => null,
}))

// No heading over an empty block.
describe('PublicLinksSection without a link', () => {
	it('is absent on a real Operation', async () => {
		const i18n = createI18nInstance('fr')
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
		const { container } = render(
			<I18nextProvider i18n={i18n}>
				<PublicLinksSection
					operationId="op-1"
					operationIsTraining={false}
					isOperationAdmin
					publicLinks={[]}
				/>
			</I18nextProvider>,
		)
		expect(container.textContent).toBe('')
	})
})
