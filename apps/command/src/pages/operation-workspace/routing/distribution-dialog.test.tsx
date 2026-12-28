import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Nouveau routage », stubbed: what each step shows, `propose` and `applyProposal` get.
const data: Record<string, unknown> = {
	positions: ['a', 'b', 'c'].map((assetId) => ({ assetId, lat: 45, lon: 5 })),
	tours: [
		{ assetId: 'a', head: { id: 'h1', poiId: 'p1', targetAssetId: null }, stops: [], legs: null },
	],
	pois: [
		{
			id: 'p1',
			name: 'Roselière',
			address: null,
			poiTypeId: 't1',
			dangerous: false,
			lat: 45,
			lon: 5,
		},
		{
			id: 'p2',
			name: 'Observatoire',
			address: null,
			poiTypeId: 't1',
			dangerous: false,
			lat: 46,
			lon: 6,
		},
		{ id: 'p3', name: 'Plage', address: null, poiTypeId: 't1', dangerous: true, lat: 47, lon: 7 },
	],
}

const proposal = {
	tours: [
		{
			assetId: 'a',
			headPoiId: 'p1',
			stops: [{ poiId: 'p2', pinned: false, eta: '2026-12-21T10:00:00Z', change: 'added' }],
			removedPoiIds: [],
			totalDurationSeconds: 600,
			totalDistanceMeters: 1200,
		},
	],
	unassigned: [{ poiId: 'p3', reason: 'unreachable' }],
	excluded: [{ assetId: 'b', reason: 'paused' }],
	stateToken: 'token',
}

const propose = vi.fn((_input: unknown, callbacks: { onSuccess: (result: unknown) => void }) =>
	callbacks.onSuccess(proposal),
)
const applyProposal = vi.fn()
const reset = vi.fn()
let applyError: unknown = null

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string }) => ({
		data: data[options.__name] ?? [],
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useMutation: (options: { __name: string }) =>
		options.__name === 'propose'
			? { mutate: propose, isPending: false, isError: false, reset }
			: {
					mutate: applyProposal,
					error: applyError,
					isError: applyError !== null,
					isPending: false,
					reset,
				},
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
vi.mock('react-map-gl/maplibre', () => import('./distribution-dialog.test-map'))

const { I18nextProvider } = await import('react-i18next')
const { DistributionDialog } = await import('./distribution-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const moyen = (
	id: string,
	name: string,
	statusCode: 'available' | 'unavailable',
	profile: 'pedestrian' | 'vehicle' = 'pedestrian',
) => ({
	id,
	name,
	profile,
	teamId: null,
	statusId: statusCode,
	statusCode,
	statusLabel: statusCode === 'available' ? 'Disponible' : 'En Pause',
})
const onClose = vi.fn()

const dialog = (assetId?: string) => (
	<I18nextProvider i18n={i18n}>
		<DistributionDialog
			operationId="op"
			assetId={assetId}
			moyens={[
				moyen('a', 'Kangoo', 'available'),
				moyen('b', 'Binôme', 'unavailable'),
				moyen('c', 'Vélo', 'available', 'vehicle'),
			]}
			teams={[]}
			poiTypes={[{ id: 't1', name: 'Écoute', color: '#f00' }]}
			onClose={onClose}
		/>
	</I18nextProvider>
)
const renderDialog = (assetId?: string) => render(dialog(assetId))

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement

beforeEach(() => {
	vi.clearAllMocks()
	applyError = null
})

describe('DistributionDialog, step 1', () => {
	it('is a dialog on its first step, with available Moyens and free POI ticked', () => {
		renderDialog()
		expect(screen.getByRole('dialog', { name: 'Nouveau routage' })).toBeTruthy()
		const current = screen.getByRole('list', { name: 'Étapes' }).querySelector('[aria-current]')
		expect(current?.textContent).toContain('Choisir Moyens et POI')
		expect(box(/Kangoo/).checked).toBe(true)
		expect(box(/Binôme/).disabled).toBe(true)
		expect(box(/Observatoire/).checked).toBe(true)
		// One counter per column.
		expect(screen.getAllByText('2 retenus sur 3')).toHaveLength(2)

		fireEvent.click(button('Proposer une répartition'))
		expect(propose).toHaveBeenCalledWith(
			{ operationId: 'op', assetIds: ['a', 'c'], poiIds: ['p2', 'p3'] },
			expect.anything(),
		)
	})

	it('never offers the POI of an active Dépêche', () => {
		renderDialog()
		fireEvent.change(screen.getByLabelText('État'), { target: { value: 'all' } })
		expect(box(/Roselière/).disabled).toBe(true)
	})

	it('keeps the choices made under a filter, and « Aucun » blocks the proposal', () => {
		renderDialog()
		fireEvent.click(box(/Observatoire/))
		fireEvent.click(box(/^Dangereux/))
		expect(screen.queryByRole('checkbox', { name: /Observatoire/ })).toBeNull()
		fireEvent.click(box(/Sélectionner tous les POI affichés/))
		fireEvent.click(box(/^Dangereux/))
		expect(box(/Observatoire/).checked).toBe(false)

		const moyens = screen.getByRole('region', { name: 'Moyens' })
		fireEvent.click(within(moyens).getByRole('button', { name: 'Aucun' }))
		expect((button('Proposer une répartition') as HTMLButtonElement).disabled).toBe(true)
	})

	it('sends only the POI that are ticked and shown', () => {
		renderDialog()
		fireEvent.change(screen.getByLabelText('Rechercher'), { target: { value: 'obs' } })
		const pois = screen.getByRole('region', { name: 'POI' })
		expect(within(pois).getByText('1 retenu sur 3')).toBeTruthy()

		fireEvent.click(button('Proposer une répartition'))
		expect(propose).toHaveBeenCalledWith(
			{ operationId: 'op', assetIds: ['a', 'c'], poiIds: ['p2'] },
			expect.anything(),
		)
	})

	it('keeps the hidden ticks, which come back when the filter is removed', () => {
		renderDialog()
		const search = screen.getByLabelText('Rechercher')
		fireEvent.change(search, { target: { value: 'obs' } })
		fireEvent.change(search, { target: { value: '' } })
		expect(box(/Plage/).checked).toBe(true)
		expect(box(/Observatoire/).checked).toBe(true)
	})

	it('sends only the Moyens that are ticked and shown', () => {
		renderDialog()
		fireEvent.change(screen.getByLabelText('Profil'), { target: { value: 'vehicle' } })
		const moyens = screen.getByRole('region', { name: 'Moyens' })
		expect(within(moyens).getByText('1 retenu sur 3')).toBeTruthy()

		fireEvent.click(button('Proposer une répartition'))
		expect(propose).toHaveBeenCalledWith(
			{ operationId: 'op', assetIds: ['c'], poiIds: ['p2', 'p3'] },
			expect.anything(),
		)
	})

	it('ticks only the Moyen it was opened from, and no POI', () => {
		renderDialog('c')
		expect(box(/Vélo/).checked).toBe(true)
		expect(box(/Kangoo/).checked).toBe(false)
		expect(box(/Observatoire/).checked).toBe(false)
	})

	it('closes on « Annuler »', () => {
		renderDialog()
		fireEvent.click(button('Annuler'))
		expect(onClose).toHaveBeenCalled()
	})
})

describe('DistributionDialog, step 2', () => {
	const propose_ = () => fireEvent.click(button('Proposer une répartition'))
	const asked = { operationId: 'op', assetIds: ['a', 'c'], poiIds: ['p2', 'p3'] }

	it('shows the proposal, what was left out, and applies it as computed', () => {
		renderDialog()
		propose_()
		const card = screen.getByTestId('proposal')
		expect(within(card).getByText('En route')).toBeTruthy()
		expect(within(card).getByText('Ajouté')).toBeTruthy()
		expect(screen.getByText('Plage : aucun itinéraire trouvé')).toBeTruthy()
		expect(screen.getByText('Binôme : en Pause')).toBeTruthy()
		expect(screen.getByText('1 changement')).toBeTruthy()

		fireEvent.click(button('Appliquer'))
		expect(applyProposal).toHaveBeenCalledWith({
			operationId: 'op',
			assetIds: ['a', 'c'],
			poiIds: ['p2', 'p3'],
			stateToken: 'token',
			tours: [{ assetId: 'a', poiIds: ['p2'] }],
		})
	})

	it('goes back to the selection with the choices and filters kept', () => {
		renderDialog()
		fireEvent.change(screen.getByLabelText('État'), { target: { value: 'all' } })
		propose_()
		fireEvent.click(button('Retour à la sélection'))
		expect((screen.getByLabelText('État') as HTMLSelectElement).value).toBe('all')
		expect(box(/Observatoire/).checked).toBe(true)
	})

	it('offers to compute again when the state has changed', () => {
		const { rerender } = renderDialog()
		propose_()
		applyError = { data: { code: 'CONFLICT' } }
		rerender(dialog())
		expect(screen.getByRole('alert').textContent).toBe('L’état a changé depuis la proposition.')
		fireEvent.click(button('Recalculer'))
		expect(propose).toHaveBeenLastCalledWith(asked, expect.anything())
		expect(screen.getByTestId('proposal')).toBeTruthy()
	})
})
