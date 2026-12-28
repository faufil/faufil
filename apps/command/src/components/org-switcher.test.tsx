import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const organization = { id: 'a', name: 'Secours du Val', tag: 'SDV', myRole: 'ADMIN' as const }
let organizations: (typeof organization)[] = [organization]

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: organizations }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ organization: { list: { queryOptions: () => ({}) } } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { renderWithRouter } = await import('@/test-router')
const { OrgSwitcher } = await import('./org-switcher')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderSwitcher() {
	return renderWithRouter(
		<I18nextProvider i18n={i18n}>
			<OrgSwitcher organization={organization} />
		</I18nextProvider>,
		'/organizations/a/operations',
	)
}

describe('OrgSwitcher', () => {
	it('with a single Organization is a fixed label', async () => {
		organizations = [organization]
		await renderSwitcher()
		expect(screen.getByText('Secours du Val')).toBeTruthy()
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.queryByText(/changer/)).toBeNull()
	})

	it('with two Organizations opens a menu that goes to the other one', async () => {
		organizations = [organization, { ...organization, id: 'b', name: 'Marais Vivants', tag: 'MV' }]
		const { router } = await renderSwitcher()
		fireEvent.keyDown(screen.getByRole('button'), { key: 'Enter' })
		const item = await screen.findByRole('menuitem', { name: /Marais Vivants/ })
		expect(item.getAttribute('href')).toBe('/organizations/b/operations')
		fireEvent.click(item)
		await waitFor(() => expect(router.state.location.pathname).toBe('/organizations/b/operations'))
		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
	})
})
