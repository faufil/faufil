import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Routage panel. Queries and mutations are stubbed: what is locked here is
// what each role sees and which call each gesture makes.
let tours: unknown[] = []
const mutations: Record<string, ReturnType<typeof vi.fn>> = {
	delete: vi.fn(),
	deleteAll: vi.fn(),
	reorder: vi.fn(),
	advance: vi.fn(),
}

const pois = [
	{ id: 'p1', name: 'Roselière', lat: 45, lon: 5 },
	{ id: 'p2', name: 'Observatoire', lat: 45.1, lon: 5.1 },
	{ id: 'p3', name: 'Plage', lat: 45.2, lon: 5.2 },
	{ id: 'p4', name: 'Parking', lat: 45.3, lon: 5.3 },
]

vi.mock('../operation-tab-link', () => import('../operation-tab-link-fake'))
vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string }) => ({
		data: options.__name === 'tours' ? tours : options.__name === 'pois' ? pois : [],
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
	useMutation: (options: { __name: string }) => ({
		mutate: mutations[options.__name],
		isPending: false,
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
		tour: {
			list: procedure('tours'),
			delete: procedure('delete'),
			deleteAll: procedure('deleteAll'),
			reorder: procedure('reorder'),
			advance: procedure('advance'),
		},
		poi: { list: procedure('pois') },
		poiAssignment: { listRoutes: procedure('routes'), listActive: procedure('active') },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { RoutingPanel } = await import('./routing-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const stop = (id: string, poiId: string, pinned = false) => ({ id, poiId, pinned })
const enRoute = {
	assetId: 'a',
	head: { id: 'h1', poiId: 'p1', targetAssetId: null },
	stops: [stop('s2', 'p2', true), stop('s3', 'p3')],
	legs: null,
}
const onCenter = vi.fn()
const onNewRouting = vi.fn()

function renderPanel(canManage = true) {
	return render(
		<I18nextProvider i18n={i18n}>
			<RoutingPanel
				onNewRouting={onNewRouting}
				operationId="op-1"
				assets={[{ id: 'a', name: 'Binôme A1' }]}
				canManage={canManage}
				onCenter={onCenter}
			/>
		</I18nextProvider>,
	)
}

const openMenu = () =>
	fireEvent.click(screen.getByRole('button', { name: 'Actions sur la Tournée de Binôme A1' }))

beforeEach(() => {
	tours = [enRoute]
	vi.clearAllMocks()
})

describe('RoutingPanel', () => {
	it('lists each Tournée in passing order with its summary', () => {
		renderPanel()
		expect(screen.getByText('1 Tournée en cours · 3 POI planifiés')).toBeTruthy()
		const rows = within(screen.getByTestId('tour-card')).getAllByRole('listitem')
		expect(rows.map((row) => row.textContent)).toEqual([
			'1RoselièreEn route—',
			'2Observatoire—',
			'3Plage—',
		])
		expect(within(rows[1] as HTMLElement).getByRole('img', { name: 'Épinglé' })).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Voir le POI libre' }).getAttribute('href')).toBe(
			'/operations/op-1/poi',
		)
	})

	it('says when no Tournée is running', () => {
		tours = []
		renderPanel()
		expect(screen.getByText('Aucune Tournée en cours.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Supprimer toutes les Tournées' })).toBeNull()
	})

	it('centres on or deletes a Tournée from its menu', () => {
		renderPanel()
		openMenu()
		fireEvent.click(screen.getByRole('button', { name: 'Centrer sur la carte' }))
		expect(onCenter).toHaveBeenCalledWith([
			{ lat: 45, lon: 5 },
			{ lat: 45.1, lon: 5.1 },
			{ lat: 45.2, lon: 5.2 },
		])
		openMenu()
		expect(screen.getByText(/Les 2 POI planifiés redeviennent libres/)).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Supprimer la Tournée' }))
		expect(mutations.delete).toHaveBeenCalledWith({ assetId: 'a' })
	})

	it('reorders the planned POI, the head staying first', () => {
		renderPanel()
		openMenu()
		fireEvent.click(screen.getByRole('button', { name: 'Réordonner' }))
		expect(screen.queryByRole('button', { name: 'Monter Roselière' })).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Monter Plage' }))
		fireEvent.click(screen.getByRole('button', { name: 'Enregistrer l’ordre' }))
		expect(mutations.reorder).toHaveBeenCalledWith({ assetId: 'a', stopIds: ['s3', 's2'] })
	})

	it('asks for confirmation before deleting every Tournée', () => {
		renderPanel()
		fireEvent.click(screen.getByRole('button', { name: 'Supprimer toutes les Tournées' }))
		expect(mutations.deleteAll).not.toHaveBeenCalled()
		const dialog = screen.getByRole('alertdialog')
		fireEvent.click(within(dialog).getByRole('button', { name: 'Supprimer toutes les Tournées' }))
		expect(mutations.deleteAll).toHaveBeenCalledWith({ operationId: 'op-1' })
	})

	it('offers the next point once the Moyen has arrived', () => {
		tours = [{ ...enRoute, head: null }]
		renderPanel()
		fireEvent.click(screen.getByRole('button', { name: 'Naviguer vers le point suivant' }))
		expect(mutations.advance).toHaveBeenCalledWith({ assetId: 'a' })
	})

	it('leaves only « Centrer » to someone who cannot manage', () => {
		tours = [{ ...enRoute, head: null }]
		renderPanel(false)
		expect(screen.getByText('Lecture seule.')).toBeTruthy()
		openMenu()
		expect(screen.getByRole('button', { name: 'Centrer sur la carte' })).toBeTruthy()
		for (const name of [
			'Nouveau routage',
			'Réordonner',
			'Supprimer la Tournée',
			'Supprimer toutes les Tournées',
			'Naviguer vers le point suivant',
		]) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}
	})
})
