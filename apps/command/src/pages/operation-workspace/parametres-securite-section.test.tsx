import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { MemberRow, OperationRow } from './dialogs'

const responders = [{ userId: 'a', name: 'Claire Vernet' }]
vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: responders }),
	useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: vi.fn() }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { SecuriteSection } = await import('./parametres-securite-section')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const operation = {
	id: 'operation',
	status: 'ACTIVE',
	sosEnabled: true,
	soloOutingEnabled: false,
	soloCheckInIntervalMinutes: 60,
	soloGraceMinutes: 5,
	soloSignalLostMinutes: 30,
	soloNoMovementEnabled: false,
	soloNoMovementMinutes: 15,
	batteryLowThresholdPercent: 20,
} as OperationRow
const members = [
	{ userId: 'a', userName: 'Claire Vernet', role: 'EDITOR' },
	{ userId: 'b', userName: 'Bastien Oller', role: 'MEMBER' },
] as MemberRow[]

function renderSection(canEditResponders: boolean) {
	render(
		<I18nextProvider i18n={i18n}>
			<SecuriteSection
				operation={operation}
				members={members}
				canEdit={false}
				canEditResponders={canEditResponders}
				isOperationAdmin={false}
			/>
		</I18nextProvider>,
	)
	return screen.getAllByRole('term').map((term) => term.textContent)
}

// Review — the server lets an Éditeur set the Responsables d'alerte, not the rest.
describe('SecuriteSection', () => {
	it('lets an Éditeur change the Responsables d’alerte and reads the rest', () => {
		const terms = renderSection(true)
		expect(screen.getByRole('button', { name: 'Ajouter' })).toBeTruthy()
		expect(screen.getByRole('button', { name: /Retirer Claire Vernet/ })).toBeTruthy()
		expect(terms).not.toContain("Responsables d'alerte")
		expect(terms).toContain('Bouton SOS')
		expect(screen.queryByRole('switch')).toBeNull()
	})

	it('reads everything for whoever may not change the Responsables d’alerte', () => {
		const terms = renderSection(false)
		expect(screen.queryByRole('button')).toBeNull()
		expect(terms[0]).toBe("Responsables d'alerte")
	})
})
