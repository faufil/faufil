import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Nouveau routage » and the Moyens without a known position. Queries and
// mutations are stubbed, as in `distribution-dialog.test.tsx`.
const located = (...assetIds: string[]) => assetIds.map((assetId) => ({ assetId, lat: 45, lon: 5 }))
const data: Record<string, unknown> = {
	pois: [
		{ id: 'p1', name: 'Plage', address: null, poiTypeId: 't1', dangerous: false, lat: 47, lon: 7 },
	],
}
// A query listed here is still loading, or failed.
let pending: Record<string, 'loading' | 'error'> = {}
const proposal = {
	tours: [],
	unassigned: [{ poiId: 'p1', reason: 'no_asset' }],
	excluded: [{ assetId: 'c', reason: 'no_position' }],
	stateToken: 'token',
}
const propose = vi.fn((_input: unknown, callbacks: { onSuccess: (result: unknown) => void }) =>
	callbacks.onSuccess(proposal),
)

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string }) => ({
		data: pending[options.__name] ? undefined : (data[options.__name] ?? []),
		isLoading: pending[options.__name] === 'loading',
		isError: pending[options.__name] === 'error',
	}),
	useMutation: () => ({ mutate: propose, isPending: false, isError: false, reset: vi.fn() }),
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

const moyen = (id: string, name: string, statusCode: 'available' | 'unavailable') => ({
	id,
	name,
	profile: 'pedestrian' as const,
	teamId: null,
	statusId: statusCode,
	statusCode,
	statusLabel: statusCode === 'available' ? 'Disponible' : 'En Pause',
})

const dialog = (assetId?: string) => (
	<I18nextProvider i18n={i18n}>
		<DistributionDialog
			operationId="op"
			assetId={assetId}
			moyens={[
				moyen('a', 'Kangoo', 'available'),
				moyen('b', 'Binôme', 'unavailable'),
				moyen('c', 'Vélo', 'available'),
			]}
			teams={[]}
			poiTypes={[{ id: 't1', name: 'Écoute', color: '#f00' }]}
			onClose={vi.fn()}
		/>
	</I18nextProvider>
)

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement
const box = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement
const hint = /doit avoir une position/

beforeEach(() => {
	vi.clearAllMocks()
	pending = {}
	data.positions = located('a')
})

describe('DistributionDialog, a Moyen without a position', () => {
	it('is greyed, says « Position inconnue », and is never sent', () => {
		render(dialog())
		const moyens = screen.getByRole('region', { name: 'Moyens' })
		expect(box(/Vélo/).disabled).toBe(true)
		expect(box(/Vélo/).checked).toBe(false)
		expect(box(/Vélo/).closest('label')?.textContent).toContain('Position inconnue')
		// A paused Moyen keeps its status, even without a position.
		expect(box(/Binôme/).closest('label')?.textContent).toContain('En Pause')
		expect(within(moyens).getByText('1 retenu sur 3')).toBeTruthy()
		expect(screen.queryByText(hint)).toBeNull()

		fireEvent.click(within(moyens).getByRole('button', { name: 'Tous les disponibles' }))
		fireEvent.click(box(/Sélectionner tous les Moyens affichés/))
		fireEvent.click(box(/Sélectionner tous les Moyens affichés/))
		expect(box(/Vélo/).checked).toBe(false)
		fireEvent.click(button('Proposer une répartition'))
		expect(propose).toHaveBeenCalledWith(
			expect.objectContaining({ assetIds: ['a'] }),
			expect.anything(),
		)
	})

	it('becomes pickable as soon as its position arrives', () => {
		const { rerender } = render(dialog())
		data.positions = located('a', 'c')
		rerender(dialog())
		expect(box(/Vélo/).disabled).toBe(false)
		expect(box(/Vélo/).checked).toBe(true)
	})

	it.each(['loading', 'error'] as const)('is not greyed while positions are %s', (state) => {
		pending = { positions: state }
		render(dialog())
		expect(box(/Vélo/).disabled).toBe(false)
		expect(screen.queryByText('Position inconnue')).toBeNull()
	})

	it('says what to do when no Moyen is available', () => {
		data.positions = []
		render(dialog())
		expect(screen.getByText(hint)).toBeTruthy()
		expect(button('Proposer une répartition').disabled).toBe(true)
	})

	it('says what to do on « Ajouter des POI à cette Tournée », and can’t propose', () => {
		render(dialog('c'))
		expect(screen.getByText(hint)).toBeTruthy()
		expect(button('Proposer une répartition').disabled).toBe(true)
	})

	it('at step 2, shows who was left out first and frames the POI left over', () => {
		render(dialog())
		fireEvent.click(button('Proposer une répartition'))
		const excluded = screen.getByText('Vélo : position inconnue')
		const unassigned = screen.getByText('Plage : aucun Moyen pour y aller')
		expect(screen.getByText('Exclu (1)')).toBeTruthy()
		expect(
			excluded.compareDocumentPosition(unassigned) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()
		expect(JSON.parse(screen.getByTestId('map').dataset.bounds ?? 'null')).toEqual([
			[7, 47],
			[7, 47],
		])
	})
})
