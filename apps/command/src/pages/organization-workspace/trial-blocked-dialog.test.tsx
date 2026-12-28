import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The window a trial Organization sees instead of the creation form while one
// of its Operations is open or in preparation (design-refs/1962-essai-24h, 08-bloque).
const mutations: Record<string, ReturnType<typeof vi.fn>> = {
	update: vi.fn(),
	delete: vi.fn(),
}
const invalidateQueries = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useMutation: (options: { key: string; onSuccess?: () => Promise<void> }) => ({
		mutate: (variables: unknown) => {
			mutations[options.key]?.(variables)
			return options.onSuccess?.()
		},
		isPending: false,
		error: null,
	}),
	useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('@/lib/trpc', () => {
	const queries = (key: string) => ({ queryKey: () => [key] })
	const mutation = (key: string) => ({
		mutationOptions: (options: object) => ({ ...options, key }),
	})
	return {
		useTRPC: () => ({
			operation: {
				list: queries('operations'),
				update: mutation('update'),
				delete: mutation('delete'),
			},
			operationMember: { listMine: queries('listMine') },
		}),
	}
})
vi.mock('@tanstack/react-router', () => ({
	Link: (props: { params: { operationId: string }; children: React.ReactNode }) => (
		<a href={`/operations/${props.params.operationId}`}>{props.children}</a>
	),
}))
vi.mock('sonner', () => ({ toast: vi.fn() }))

const { I18nextProvider } = await import('react-i18next')
const { TrialBlockedDialog, formatTrialEnd, blockingTrialOperation } = await import(
	'./trial-blocked-dialog'
)

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const operation = (status: 'ACTIVE' | 'PREPARING' | 'CLOSED', id = 'op-1') => ({
	id,
	name: 'Reconnaissance du dimanche',
	status,
	type: 'REAL' as const,
	owningOrganizationId: 'org-1',
	createdAt: new Date('2026-12-23T08:00:00Z'),
	updatedAt: new Date('2026-12-23T08:00:00Z'),
	activatedAt: status === 'PREPARING' ? null : new Date('2026-12-23T08:00:00Z'),
	closedAt: null,
	plannedEndAt: status === 'ACTIVE' ? new Date(Date.now() + 60 * 60 * 1000) : null,
	assetCount: 0,
	memberCount: 1,
	perimeter: null,
})

const onCleared = vi.fn()
const onOpenChange = vi.fn()

beforeEach(() => {
	for (const mock of [...Object.values(mutations), onCleared, onOpenChange]) {
		mock.mockReset()
	}
})

function renderDialog(
	status: 'ACTIVE' | 'PREPARING',
	rights: { isOperationAdmin: boolean; canOpen: boolean },
) {
	render(
		<I18nextProvider i18n={i18n}>
			<TrialBlockedDialog
				operation={operation(status) as never}
				{...rights}
				organizationId="org-1"
				open
				onOpenChange={onOpenChange}
				onCleared={onCleared}
			/>
		</I18nextProvider>,
	)
	return screen.getByRole('dialog')
}

describe('TrialBlockedDialog — open Operation', () => {
	it('lets an Operation Admin close it, then opens the form', async () => {
		const dialog = renderDialog('ACTIVE', { isOperationAdmin: true, canOpen: true })
		expect(within(dialog).getByText("Clôturez d'abord l'Opération ouverte")).toBeTruthy()
		expect(dialog.textContent).toContain("Pendant l'essai, vous avez une Opération à la fois.")
		expect(dialog.textContent).toContain('Reconnaissance du dimanche est ouverte jusqu')
		expect(dialog.textContent).toContain('Elle ne pourra pas être rouverte.')

		fireEvent.click(within(dialog).getByRole('button', { name: "Clôturer l'Opération" }))
		expect(mutations.update).toHaveBeenCalledWith({ id: 'op-1', status: 'CLOSED' })
		await waitFor(() => expect(onCleared).toHaveBeenCalled())
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('asks someone without the rights to turn to an Admin, with no close button', () => {
		const dialog = renderDialog('ACTIVE', { isOperationAdmin: false, canOpen: true })
		expect(dialog.textContent).toContain("Demandez à un Admin de l'Opération de la clôturer.")
		expect(dialog.textContent).not.toContain('Clôturez-la')
		expect(within(dialog).queryByRole('button', { name: "Clôturer l'Opération" })).toBeNull()
		expect(within(dialog).getByRole('button', { name: 'Annuler' })).toBeTruthy()
	})
})

describe('TrialBlockedDialog — Operation in preparation', () => {
	it('lets an Operation Admin continue it or delete it through the confirmation', async () => {
		const dialog = renderDialog('PREPARING', { isOperationAdmin: true, canOpen: true })
		expect(within(dialog).getByText('Vous avez déjà une Opération en préparation')).toBeTruthy()
		expect(dialog.textContent).toContain(
			'Continuez Reconnaissance du dimanche, ou supprimez-la pour en créer une autre.',
		)

		const go = within(dialog).getByRole('link', { name: 'Continuer la préparation' })
		expect(go.getAttribute('href')).toBe('/operations/op-1')

		fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
		const confirm = screen.getByRole('alertdialog')
		expect(mutations.delete).not.toHaveBeenCalled()
		fireEvent.click(within(confirm).getByRole('button', { name: 'Supprimer' }))
		expect(mutations.delete).toHaveBeenCalledWith({ id: 'op-1' })
		await waitFor(() => expect(onCleared).toHaveBeenCalled())
	})

	it('asks someone without the rights to turn to an Admin, with no delete button', () => {
		const dialog = renderDialog('PREPARING', { isOperationAdmin: false, canOpen: true })
		expect(dialog.textContent).toContain('Reconnaissance du dimanche est en préparation.')
		expect(dialog.textContent).toContain("Demandez à un Admin de l'Opération de la supprimer.")
		expect(within(dialog).queryByRole('button', { name: 'Supprimer' })).toBeNull()
		expect(within(dialog).getByRole('link', { name: 'Continuer la préparation' })).toBeTruthy()
	})
})

describe('blockingTrialOperation', () => {
	it('picks the open Operation first, then one in preparation, never a closed one', () => {
		const closed = operation('CLOSED', 'closed')
		const preparing = operation('PREPARING', 'preparing')
		const active = operation('ACTIVE', 'active')
		expect(blockingTrialOperation([closed, preparing, active] as never)?.id).toBe('active')
		expect(blockingTrialOperation([closed, preparing] as never)?.id).toBe('preparing')
		expect(blockingTrialOperation([closed] as never)).toBeNull()
		expect(blockingTrialOperation(undefined)).toBeNull()
	})
})

describe('formatTrialEnd', () => {
	const now = new Date(2026, 11, 24, 15, 0)
	it('names tomorrow and today, and dates a later day', () => {
		expect(formatTrialEnd(new Date(2026, 11, 25, 14, 33), 'fr', now)).toBe('demain, 14:33')
		expect(formatTrialEnd(new Date(2026, 11, 24, 18, 5), 'fr', now)).toBe('aujourd’hui, 18:05')
		expect(formatTrialEnd(new Date(2026, 11, 27, 9, 0), 'fr', now)).toBe('27 décembre, 09:00')
	})
})
