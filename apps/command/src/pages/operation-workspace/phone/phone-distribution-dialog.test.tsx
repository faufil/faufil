import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Nouveau routage » on a phone, stubbed: one step at a time, nothing sent before
// « Appliquer », an order changed without dragging, and closing after a choice asks first.
const data: Record<string, unknown> = {
	positions: ['a', 'c'].map((assetId) => ({ assetId, lat: 45, lon: 5 })),
	tours: [],
	pois: ['Roselière', 'Observatoire', 'Plage', 'Parking'].map((name, index) => ({
		id: `p${index + 1}`,
		name,
		address: null,
		poiTypeId: 't1',
		dangerous: false,
		lat: 45 + index / 10,
		lon: 5,
	})),
}

const stop = (poiId: string, eta: string) => ({ poiId, pinned: false, eta, change: 'added' })
const proposal = {
	tours: [
		{
			assetId: 'a',
			headPoiId: null,
			stops: [stop('p1', '2026-12-21T10:00:00Z'), stop('p2', '2026-12-21T10:10:00Z')],
			removedPoiIds: [],
			totalDurationSeconds: 600,
			totalDistanceMeters: 1200,
		},
		{
			assetId: 'c',
			headPoiId: null,
			stops: [stop('p3', '2026-12-21T10:05:00Z'), stop('p4', '2026-12-21T10:20:00Z')],
			removedPoiIds: [],
			totalDurationSeconds: 900,
			totalDistanceMeters: 2400,
		},
	],
	unassigned: [],
	excluded: [],
	stateToken: 'token',
}

const propose = vi.fn((_input: unknown, callbacks: { onSuccess: (result: unknown) => void }) =>
	callbacks.onSuccess(proposal),
)
const applyProposal = vi.fn()
const evaluateOrder = vi.fn(() => new Promise(() => undefined))

vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => true }))
vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string }) => ({
		data: data[options.__name] ?? [],
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useMutation: (options: { __name: string }) => ({
		mutate: options.__name === 'propose' ? propose : applyProposal,
		mutateAsync: evaluateOrder,
		error: null,
		isError: false,
		isPending: false,
		reset: vi.fn(),
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: () => ({ __name: name }),
		mutationOptions: () => ({ __name: name }),
	}
}
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		tour: { list: procedure('tours') },
		poi: { list: procedure('pois') },
		poiAssignment: { listRoutes: procedure('routes'), listActive: procedure('active') },
		position: { listCurrent: procedure('positions') },
		distribution: new Proxy({}, { get: (_router, name) => procedure(String(name)) }),
	}),
}))
vi.mock('react-map-gl/maplibre', () => import('../routing/distribution-dialog.test-map'))

const { I18nextProvider } = await import('react-i18next')
const { DistributionDialog } = await import('../routing/distribution-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const moyen = (id: string, name: string) => ({
	id,
	name,
	profile: 'pedestrian' as const,
	teamId: null,
	statusId: 'available',
	statusCode: 'available' as const,
	statusLabel: 'Disponible',
})
const onClose = vi.fn()

function renderDialog() {
	return render(
		<I18nextProvider i18n={i18n}>
			<DistributionDialog
				operationId="op"
				moyens={[moyen('a', 'Kangoo'), moyen('c', 'Vélo')]}
				teams={[]}
				poiTypes={[{ id: 't1', name: 'Écoute', color: '#f00' }]}
				onClose={onClose}
			/>
		</I18nextProvider>,
	)
}

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement
const step = () => screen.getByRole('dialog').querySelector('[aria-live]')?.textContent

beforeEach(() => {
	vi.clearAllMocks()
})

describe('PhoneDistributionDialog', () => {
	it('creates a routing of two Moyens and four POI step by step, up to « Appliquer »', () => {
		renderDialog()
		expect(screen.getByTestId('phone-distribution')).toBeTruthy()
		expect(step()).toBe('Étape 1 sur 3 : Moyens')
		expect(box(/Kangoo/).checked).toBe(true)
		expect(screen.queryByRole('checkbox', { name: /Observatoire/ })).toBeNull()
		expect(screen.getByText('2 Moyens')).toBeTruthy()

		fireEvent.click(button('Suivant'))
		expect(step()).toBe('Étape 2 sur 3 : POI')
		expect(box(/Parking/).checked).toBe(true)
		expect(screen.getByText('4 POI')).toBeTruthy()
		fireEvent.click(button('Proposer'))
		expect(propose).toHaveBeenCalledWith(
			// In name order, as listed.
			{ operationId: 'op', assetIds: ['a', 'c'], poiIds: ['p2', 'p4', 'p3', 'p1'] },
			expect.anything(),
		)

		expect(step()).toBe('Étape 3 sur 3 : Proposition')
		expect(screen.getAllByTestId('proposal')).toHaveLength(2)
		// Nothing is sent before « Appliquer »: computing a proposal changes nothing.
		expect(applyProposal).not.toHaveBeenCalled()
		fireEvent.click(button('Appliquer'))
		expect(applyProposal).toHaveBeenCalledWith({
			operationId: 'op',
			assetIds: ['a', 'c'],
			poiIds: ['p2', 'p4', 'p3', 'p1'],
			stateToken: 'token',
			tours: [
				{ assetId: 'a', poiIds: ['p1', 'p2'] },
				{ assetId: 'c', poiIds: ['p3', 'p4'] },
			],
		})
	})

	it('cannot go on without a Moyen, and « Retour » keeps the choices', () => {
		renderDialog()
		fireEvent.click(button('Aucun'))
		expect(button('Suivant').disabled).toBe(true)
		fireEvent.click(box(/Vélo/))
		fireEvent.click(button('Suivant'))
		fireEvent.click(box(/Plage/))
		fireEvent.click(button('Retour'))
		expect(box(/Kangoo/).checked).toBe(false)
		expect(box(/Vélo/).checked).toBe(true)
		fireEvent.click(button('Suivant'))
		expect(box(/Plage/).checked).toBe(false)
	})

	it('changes an order with « Monter » and « Descendre », and applies it', () => {
		renderDialog()
		fireEvent.click(button('Suivant'))
		fireEvent.click(button('Proposer'))
		const kangoo = screen.getAllByTestId('proposal')[0] as HTMLElement
		fireEvent.click(within(kangoo).getByRole('button', { name: 'Réordonner' }))
		expect(button('Monter Roselière').disabled).toBe(true)
		fireEvent.click(button('Descendre Roselière'))
		expect(evaluateOrder).toHaveBeenCalledWith({
			operationId: 'op',
			assetId: 'a',
			poiIds: ['p2', 'p1'],
		})
		fireEvent.click(button('Appliquer'))
		expect(applyProposal).toHaveBeenCalledWith(
			expect.objectContaining({
				tours: [
					{ assetId: 'a', poiIds: ['p2', 'p1'] },
					{ assetId: 'c', poiIds: ['p3', 'p4'] },
				],
			}),
		)
	})

	it('opens the map of the proposal from a button', () => {
		renderDialog()
		fireEvent.click(button('Suivant'))
		fireEvent.click(button('Proposer'))
		expect(screen.queryByTestId('phone-distribution-map')).toBeNull()
		fireEvent.click(button('Voir sur la carte'))
		expect(within(screen.getByTestId('phone-distribution-map')).getByTestId('map')).toBeTruthy()
		fireEvent.click(button('Fermer la carte'))
		expect(screen.queryByTestId('phone-distribution-map')).toBeNull()
	})

	it('closes at once while nothing is chosen', () => {
		renderDialog()
		fireEvent.click(button('Fermer'))
		expect(onClose).toHaveBeenCalled()
	})

	it('asks before closing once a choice is made', () => {
		renderDialog()
		fireEvent.click(box(/Vélo/))
		fireEvent.click(button('Fermer'))
		expect(onClose).not.toHaveBeenCalled()
		const confirm = screen.getByRole('alertdialog', { name: 'Abandonner ce routage ?' })
		fireEvent.click(within(confirm).getByRole('button', { name: 'Continuer' }))
		expect(onClose).not.toHaveBeenCalled()
		expect(box(/Vélo/).checked).toBe(false)

		fireEvent.click(button('Fermer'))
		fireEvent.click(button('Abandonner'))
		expect(onClose).toHaveBeenCalled()
		expect(applyProposal).not.toHaveBeenCalled()
	})
})
