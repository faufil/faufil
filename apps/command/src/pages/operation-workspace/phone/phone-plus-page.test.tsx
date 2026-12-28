import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Plus »: the tabs the bar has no room for, with the rail's access rules.
let compact = true
let experimental = false

vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => compact }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { experimental } }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ instanceAdmin: { amExperimental: { queryOptions: () => ({}) } } }),
}))
vi.mock('@/lib/auth-client', () => ({
	authClient: { useSession: () => ({ data: { user: { name: 'Claire Vernet', email: 'c@x' } } }) },
}))
vi.mock('../workspace-context', () => ({ useOperationWorkspace: () => ({ operationId: 'op-1' }) }))
vi.mock('@/components/feedback-button', () => ({ FeedbackDialog: () => null }))
vi.mock('@tanstack/react-router', () => ({
	Link: ({
		to,
		children,
		className,
	}: { to: string; children: React.ReactNode; className?: string }) => (
		<a href={to} className={className}>
			{children}
		</a>
	),
	Navigate: ({ to }: { to: string }) => <p>redirect {to}</p>,
}))

const { OperationPlusTab } = await import('./phone-plus-page')
const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})
beforeEach(() => {
	compact = true
	experimental = false
})

const renderPlus = () =>
	render(
		<I18nextProvider i18n={i18n}>
			<OperationPlusTab />
		</I18nextProvider>,
	)
const labels = () => screen.getAllByRole('listitem').map((li) => li.textContent)

describe('OperationPlusTab', () => {
	it('lists the other tabs, then the account', () => {
		renderPlus()
		expect(labels()).toEqual([
			'Routage',
			'Calques',
			'Fichiers',
			'Paramètres',
			'Mon profil',
			'LangueFrançais',
			'Aide',
			'Envoyer un retour',
		])
		expect(screen.getByRole('heading', { name: 'Claire Vernet' })).toBeTruthy()
	})

	it('shows the Rejeu to an « expérimental » account only, as the rail does', () => {
		experimental = true
		renderPlus()
		expect(labels()).toContain('Rejeu')
	})

	it('leads back to Pilotage from 768 px up', () => {
		compact = false
		renderPlus()
		expect(screen.getByText('redirect /operations/$operationId/equipes')).toBeTruthy()
	})
})
