import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth-client', () => ({ authClient: { signOut: vi.fn() } }))

const { I18nextProvider } = await import('react-i18next')
const { renderWithRouter } = await import('@/test-router')
const { UserMenu } = await import('./user-menu')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const user = { name: 'Camille Martin', email: 'camille@example.org', image: null }

async function openMenu(isInstanceManager: boolean) {
	const rendered = await renderWithRouter(
		<I18nextProvider i18n={i18n}>
			<UserMenu user={user} isInstanceManager={isInstanceManager} />
		</I18nextProvider>,
		'/my-operations',
	)
	fireEvent.keyDown(screen.getByRole('button', { name: /Camille Martin/ }), { key: 'Enter' })
	await screen.findByRole('menu')
	return rendered
}

// The pages of the avatar menu are real links: Cmd + clic opens a new browser tab.
describe('UserMenu', () => {
	it.each([
		['Mes organisations', '/organizations'],
		['Mes opérations', '/my-operations'],
		['Administration', '/instance-admin'],
		['Paramètres', '/profile'],
	])('« %s » is a menu entry pointing at %s', async (name, href) => {
		await openMenu(true)
		const item = screen.getByRole('menuitem', { name })
		expect(item.tagName).toBe('A')
		expect(item.getAttribute('href')).toBe(href)
	})

	it('shows « Administration » to an Instance Manager only', async () => {
		await openMenu(false)
		expect(screen.queryByRole('menuitem', { name: 'Administration' })).toBeNull()
	})

	it('changes page and closes the menu on a plain click', async () => {
		const { router } = await openMenu(true)
		fireEvent.click(screen.getByRole('menuitem', { name: 'Administration' }))
		await waitFor(() => expect(router.state.location.pathname).toBe('/instance-admin'))
		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
	})
})
