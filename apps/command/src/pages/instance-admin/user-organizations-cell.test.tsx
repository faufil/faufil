import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Organisations of each person in the Utilisateurs list.

vi.mock('@tanstack/react-router', () => ({
	Link: ({ children, title, params }: { children: ReactNode; title?: string; params?: object }) => (
		<a href={`/fiche/${Object.values(params ?? {}).join('/')}`} title={title}>
			{children}
		</a>
	),
}))

const { UserOrganizations } = await import('./user-organizations-cell')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
const renderFr = (node: ReactNode) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)

const org = (n: number, logoUrl: string | null = null) => ({
	id: `org-${n}`,
	name: `Organisation ${n} au nom assez long pour être coupé`,
	tag: `O${n}`,
	logoUrl,
})
const orgs = (count: number) => Array.from({ length: count }, (_, index) => org(index + 1))

describe('UserOrganizations', () => {
	it('says « Aucune » without any', () => {
		renderFr(<UserOrganizations user={{ organizationCount: 0, organizations: [] }} />)
		expect(screen.getByText('Aucune')).toBeTruthy()
	})

	it('lists one or two side by side, each with its logo or its sigle and a link to its fiche', () => {
		const { container } = renderFr(
			<UserOrganizations
				user={{ organizationCount: 2, organizations: [org(1, '/logo.png'), org(2)] }}
			/>,
		)
		const items = screen.getAllByRole('listitem')
		expect(items).toHaveLength(2)
		const first = within(items[0] as HTMLElement).getByRole('link')
		expect(first.getAttribute('href')).toBe('/fiche/org-1')
		expect(first.getAttribute('title')).toBe(org(1).name)
		expect(container.querySelector('img')?.getAttribute('src')).toBe('/logo.png')
		expect(within(items[1] as HTMLElement).getByText('O2')).toBeTruthy()
	})

	it('from three, their number; the list opens on keyboard focus and closes with Escape', async () => {
		const user = userEvent.setup()
		renderFr(<UserOrganizations user={{ organizationCount: 3, organizations: orgs(3) }} />)
		const trigger = screen.getByRole('button', { name: '3 Organisations' })
		expect(screen.queryByRole('link')).toBeNull()
		expect(screen.queryByRole('tooltip')).toBeNull()

		await user.tab()
		expect(document.activeElement).toBe(trigger)
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).toContain(org(1).name)
		expect(tooltip.textContent).toContain(org(3).name)

		await user.keyboard('{Escape}')
		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
	})

	it('past ten, the first ten and how many are left', async () => {
		const user = userEvent.setup()
		renderFr(<UserOrganizations user={{ organizationCount: 12, organizations: orgs(10) }} />)
		await user.tab()
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).toContain(org(10).name)
		expect(tooltip.textContent).toContain('et 2 autres')
	})
})
