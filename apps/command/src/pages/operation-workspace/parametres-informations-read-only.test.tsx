import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
	useQuery: () => ({ data: undefined }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { InformationsSection } = await import('./parametres-informations-section')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const operation = (status: OperationRow['status']) =>
	({ id: 'op-1', name: 'Veille de Pâques', type: 'REAL', status, closedAt: null }) as OperationRow

function renderSection(op: OperationRow, isOperationAdmin: boolean) {
	render(
		<I18nextProvider i18n={i18n}>
			<InformationsSection
				operation={op}
				canManageOps
				isOperationAdmin={isOperationAdmin}
				readOnly={false}
				editable={false}
				onOperationDeleted={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

const value = (label: string) =>
	screen.getByText(label, { selector: 'dt' }).nextSibling?.textContent

// « Général » for whoever may not rename the Operation: values, no greyed control.
describe('Général, read-only', () => {
	it('shows an Admin a closed Operation as values, reopened from the banner, still deletable', () => {
		renderSection(operation('CLOSED'), true)
		expect(screen.queryByRole('textbox')).toBeNull()
		expect(value('Nom')).toBe('Veille de Pâques')
		expect(value('Type')).toBe('Réelle')
		expect(screen.queryByRole('button', { name: 'Rouvrir l’opération' })).toBeNull()
		expect(screen.getByRole('button', { name: 'Supprimer…' })).toBeTruthy()
	})

	// `operation.update` and `operation.delete` are an Operation Admin's.
	it('gives an Éditeur or a Membre no step button and no deletion', () => {
		renderSection(operation('ACTIVE'), false)
		expect(screen.queryByRole('textbox')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Clôturer l’opération' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Supprimer…' })).toBeNull()
	})
})
