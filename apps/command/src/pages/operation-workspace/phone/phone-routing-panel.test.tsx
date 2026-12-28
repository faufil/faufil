import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Routage panel on a phone: what each role sees and which call each touch makes.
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
const { PhoneRoutingPanel } = await import('./phone-routing-panel')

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
	stops: [stop('s2', 'p2', true), stop('s3', 'p3'), stop('s4', 'p4')],
	legs: null,
}
const onCenter = vi.fn()
const onNewRouting = vi.fn()

function renderPanel(canManage = true) {
	return render(
		<I18nextProvider i18n={i18n}>
			<PhoneRoutingPanel
				onNewRouting={onNewRouting}
				operationId="op-1"
				assets={[{ id: 'a', name: 'Binôme A1' }]}
				canManage={canManage}
				onCenter={onCenter}
			/>
		</I18nextProvider>,
	)
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const openMenu = () => fireEvent.click(button('Actions sur la Tournée de Binôme A1'))

beforeEach(() => {
	tours = [enRoute]
	vi.clearAllMocks()
})

describe('PhoneRoutingPanel', () => {
	it('shows each Tournée under its Moyen, its POI numbered in passing order', () => {
		renderPanel()
		expect(screen.getByRole('heading', { name: 'Binôme A1' })).toBeTruthy()
		expect(screen.getByText('1 Tournée en cours · 4 POI planifiés')).toBeTruthy()
		const rows = within(screen.getByTestId('tour-card')).getAllByRole('listitem')
		expect(rows.map((row) => row.textContent)).toEqual([
			'1RoselièreEn route—',
			'2Observatoire—',
			'3Plage—',
			'4Parking—',
		])
		fireEvent.click(button('Nouveau routage'))
		expect(onNewRouting).toHaveBeenCalledWith()
	})

	it('opens the menu from the bottom with every entry of the desktop', () => {
		renderPanel()
		openMenu()
		const menu = screen.getByTestId('phone-tour-menu')
		expect(
			within(menu)
				.getAllByRole('button')
				.map((entry) => entry.textContent),
		).toEqual([
			'Ajouter des POI à cette Tournée',
			'Réordonner',
			'Centrer sur la carte',
			'Supprimer la Tournée',
		])
		fireEvent.click(within(menu).getByRole('button', { name: 'Ajouter des POI à cette Tournée' }))
		expect(onNewRouting).toHaveBeenCalledWith('a')
		expect(screen.queryByTestId('phone-tour-menu')).toBeNull()

		openMenu()
		fireEvent.click(button('Supprimer la Tournée'))
		expect(mutations.delete).toHaveBeenCalledWith({ assetId: 'a' })
	})

	it('reorders with « Monter » and « Descendre », without dragging', () => {
		renderPanel()
		openMenu()
		fireEvent.click(button('Réordonner'))
		expect(screen.queryByRole('button', { name: 'Monter Roselière' })).toBeNull()
		expect(button('Monter Observatoire').disabled).toBe(true)
		expect(button('Descendre Parking').disabled).toBe(true)
		fireEvent.click(button('Descendre Observatoire'))
		fireEvent.click(button('Monter Parking'))
		fireEvent.click(button('Enregistrer l’ordre'))
		expect(mutations.reorder).toHaveBeenCalledWith({ assetId: 'a', stopIds: ['s3', 's4', 's2'] })
	})

	it('cancels a new order without sending it', () => {
		renderPanel()
		openMenu()
		fireEvent.click(button('Réordonner'))
		fireEvent.click(button('Monter Plage'))
		fireEvent.click(button('Annuler'))
		expect(mutations.reorder).not.toHaveBeenCalled()
		const rows = within(screen.getByTestId('tour-card')).getAllByRole('listitem')
		expect(rows[1]?.textContent).toBe('2Observatoire—')
	})

	it('leaves only « Centrer » to someone who cannot manage', () => {
		tours = [{ ...enRoute, head: null }]
		renderPanel(false)
		openMenu()
		const menu = screen.getByTestId('phone-tour-menu')
		expect(
			within(menu)
				.getAllByRole('button')
				.map((entry) => entry.textContent),
		).toEqual(['Centrer sur la carte'])
		for (const name of ['Nouveau routage', 'Naviguer vers le point suivant']) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}
	})
})
