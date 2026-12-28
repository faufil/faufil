import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

// The members of a blocked Organization see a banner, never the reason.
const { I18nextProvider } = await import('react-i18next')
const { OrganizationBlockedBanner } = await import('./organization-blocked-banner')

function renderBanner(blockedAt: Date | null) {
	return render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<OrganizationBlockedBanner blockedAt={blockedAt} />
		</I18nextProvider>,
	)
}

describe('OrganizationBlockedBanner', () => {
	it('says the Organization is blocked and links the address to write to', () => {
		renderBanner(new Date('2026-12-28'))
		expect(screen.getByRole('alert').textContent).toBe(
			'Organisation bloquée. Écrivez à hello@faufil.org.',
		)
		expect(screen.getByRole('link').getAttribute('href')).toBe('mailto:hello@faufil.org')
	})

	it('shows nothing while the Organization is not blocked', () => {
		const { container } = renderBanner(null)
		expect(container.innerHTML).toBe('')
	})
})
