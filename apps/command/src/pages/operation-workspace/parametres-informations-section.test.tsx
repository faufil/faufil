import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

// A name save never carries a status (a stale status once silently
// reactivated a closed Operation); progress is its own gesture, a step button behind
// a confirm dialog.
const updateMutateAsync = vi.fn().mockResolvedValue(undefined)
// Like the real one: the confirm dialog calls `.mutate` with its own callbacks.
const updateMutate = vi.fn(
	(_input: unknown, options?: { onSuccess?: () => void; onError?: () => void }) => {
		options?.onSuccess?.()
	},
)
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: updateMutate, mutateAsync: updateMutateAsync, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
	useQuery: () => ({ data: undefined }),
}))

// Every `trpc.<router>.<procedure>.mutationOptions(...)` call just needs to not throw —
// `useMutation` is mocked above and ignores its argument.
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
vi.mock('sonner', () => ({ toast: vi.fn() }))

const { I18nextProvider } = await import('react-i18next')
const { InformationsSection } = await import('./parametres-informations-section')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	updateMutate.mockClear()
	updateMutateAsync.mockClear()
})

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const ORGANIZATION_ID = '22222222-2222-2222-2222-222222222222'

function makeOperation(overrides: Partial<OperationRow> = {}): OperationRow {
	return {
		id: OPERATION_ID,
		name: 'Opération Alpha',
		owningOrganizationId: ORGANIZATION_ID,
		pendingOwnerOrganizationId: null,
		status: 'ACTIVE',
		type: 'REAL',
		selfServiceAssetChangeEnabled: true,
		fieldRepliesEnabled: true,
		sosEnabled: true,
		soloOutingEnabled: false,
		soloCheckInIntervalMinutes: 60,
		soloGraceMinutes: 5,
		soloSignalLostMinutes: 30,
		soloNoMovementEnabled: false,
		soloNoMovementMinutes: 15,
		batteryLowThresholdPercent: 20,
		fieldPoiCreationEnabled: true,
		fieldPoiSelfAssignmentEnabled: true,
		fieldTourReorderEnabled: false,
		tourAutoAdvanceEnabled: false,
		dangerousPoiAvoidanceRadiusMeters: 10,
		perimeter: null,
		activatedAt: '2026-09-01T00:00:00Z',
		plannedEndAt: null,
		closedAt: null,
		createdAt: '2026-08-01T00:00:00Z',
		updatedAt: '2026-08-01T00:00:00Z',
		...overrides,
	}
}

function renderSection(
	operation: OperationRow,
	props: { isOperationAdmin?: boolean; editable?: boolean } = {},
) {
	const isOperationAdmin = props.isOperationAdmin ?? true
	return render(
		<I18nextProvider i18n={i18n}>
			<InformationsSection
				operation={operation}
				canManageOps={true}
				isOperationAdmin={isOperationAdmin}
				readOnly={false}
				editable={props.editable ?? (isOperationAdmin && operation.status !== 'CLOSED')}
				onOperationDeleted={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

describe('InformationsSection', () => {
	it('saves a rename without any status', async () => {
		renderSection(makeOperation({ status: 'PREPARING' }))

		fireEvent.change(screen.getByLabelText('Nom'), { target: { value: ' Alpha renommée ' } })
		fireEvent.blur(screen.getByLabelText('Nom'))

		await waitFor(() => expect(updateMutateAsync).toHaveBeenCalledTimes(1))
		expect(updateMutateAsync).toHaveBeenCalledWith({ id: OPERATION_ID, name: 'Alpha renommée' })
		expect(screen.queryByText("Ouvrir l'Opération ?")).toBeNull()
	})

	it('shows the three steps with the current one marked', () => {
		renderSection(makeOperation({ status: 'ACTIVE' }))
		const steps = screen.getAllByRole('listitem')
		expect(steps.map((step) => step.getAttribute('aria-current'))).toEqual([null, 'step', null])
		expect(screen.getByText('Préparation')).toBeTruthy()
		expect(screen.getByText('Clôturée')).toBeTruthy()
	})

	it('closes an active Operation only after the confirm dialog', async () => {
		renderSection(makeOperation({ status: 'ACTIVE' }))

		fireEvent.click(screen.getByRole('button', { name: 'Clôturer l’opération' }))
		expect(updateMutate).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('button', { name: 'Clôturer' }))
		await waitFor(() => expect(updateMutate).toHaveBeenCalledTimes(1))
		expect(updateMutate.mock.calls[0]?.[0]).toEqual({ id: OPERATION_ID, status: 'CLOSED' })
	})

	it('offers to start a preparing Operation', () => {
		renderSection(makeOperation({ status: 'PREPARING' }))
		expect(screen.getByRole('button', { name: 'Démarrer l’opération' })).toBeTruthy()
	})
})
