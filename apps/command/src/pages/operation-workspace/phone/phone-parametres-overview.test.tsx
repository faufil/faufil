import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { Info, Scan, Shapes, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The list Paramètres opens on, on a phone (design-refs/2557, 15-parametres).

vi.mock('@tanstack/react-router', () => ({
	Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
		<a href={to} {...props}>
			{children}
		</a>
	),
}))

const { PhoneParametresOverview } = await import('./phone-parametres-overview')
const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

const entries = [
	{ section: 'moyens' as const, title: 'Moyens et équipes', icon: Truck, lines: ['10 Moyens'] },
	{ section: 'types-moyens' as const, title: 'Types', icon: Shapes, lines: ['5', '7 · 3'] },
	{
		section: 'zone' as const,
		title: 'Zone et itinéraires',
		icon: Scan,
		lines: ['Pas de carte'],
		warning: 'Zone à définir',
	},
	{ section: 'general' as const, title: 'Général', icon: Info, lines: ['Ouverte', 'Réelle'] },
]

function renderOverview(pending: Parameters<typeof PhoneParametresOverview>[0]['pending']) {
	render(
		<I18nextProvider i18n={i18n}>
			<PhoneParametresOverview operationId="op-1" pending={pending} entries={entries} />
		</I18nextProvider>,
	)
}

describe('PhoneParametresOverview', () => {
	it('lists the sections in the mockup order, each line with its details', () => {
		renderOverview([])
		const links = screen.getAllByRole('link')
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'/operations/$operationId/parametres/general',
			'/operations/$operationId/parametres/zone',
			'/operations/$operationId/parametres/moyens',
			'/operations/$operationId/parametres/types-moyens',
		])
		expect(links[0]?.textContent).toBe('GénéralOuverte · Réelle')
		expect(links[1]?.textContent).toContain('Zone à définir')
	})

	it('puts each point « À régler » first, with its button', () => {
		renderOverview(['admins'])
		const action = screen.getByRole('link', { name: 'Ajouter un Admin' })
		expect(action.getAttribute('href')).toBe('/operations/$operationId/parametres/participants')
		expect(screen.getByText('Un seul Admin')).toBeTruthy()
	})
})
