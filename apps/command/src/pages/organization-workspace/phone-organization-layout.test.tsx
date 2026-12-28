import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// An Organization page on a phone: the switcher and the menu button on top,
// the page under them, the menu in a full-screen window that a chosen page closes.
let pathname = '/organizations/org-1/operations'

vi.mock('@tanstack/react-router', () => ({
	Outlet: () => <p>page</p>,
	useLocation: ({ select }: { select: (l: { pathname: string }) => string }) =>
		select({ pathname }),
}))
vi.mock('@/components/org-switcher', () => ({ OrgSwitcher: () => <p>switcher</p> }))
vi.mock('@/components/org-sidebar-nav', () => ({
	OrgNavEntries: () => <a href="/organizations/org-1/people">Personnes</a>,
}))

const { PhoneOrganizationLayout } = await import('./phone-organization-layout')
const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

const organization = { id: 'org-1', name: 'Secours du Val', tag: 'SDV' }
const layout = () => (
	<I18nextProvider i18n={i18n}>
		<PhoneOrganizationLayout organization={organization} />
	</I18nextProvider>
)

describe('PhoneOrganizationLayout', () => {
	it('shows the switcher and the page, the menu closed', () => {
		render(layout())
		expect(screen.getByText('switcher')).toBeTruthy()
		expect(screen.getByText('page')).toBeTruthy()
		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('opens the menu from its button, and a chosen page closes it', () => {
		const { rerender } = render(layout())
		fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }))
		const dialog = screen.getByRole('dialog', { name: 'Menu de l’organisation' })
		expect(dialog.querySelector('a')?.textContent).toBe('Personnes')

		pathname = '/organizations/org-1/people'
		rerender(layout())
		expect(screen.queryByRole('dialog')).toBeNull()
	})
})
