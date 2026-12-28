import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PoiTypeRow, ZoneTypeRow } from '@/components/type-dialogs'

import type { PoiRow } from '../dialogs'
import type { PoiPanelProps } from '../poi-panel'
import { PhonePoiPin } from './phone-poi-pin'

// The Points tab on a phone: « Ajouter », a point placed at the visible middle
// of the map, a Zone drawn from the same panel, and a line's actions under it.

const mutate = vi.fn()
const pois: Partial<PoiRow>[] = [
	{ id: 'poi-1', name: 'Citerne de Sallières', poiTypeId: 'water', lat: 44.7, lon: 5.4 },
]
vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { which?: string }) => ({
		data: options.which === 'poi' ? pois : [],
		isError: false,
		refetch: vi.fn(),
	}),
	useMutation: () => ({ mutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		poi: {
			list: { queryOptions: () => ({ which: 'poi' }), queryKey: () => [] },
			create: { mutationOptions: () => ({}) },
			update: { mutationOptions: () => ({}) },
		},
		zone: {
			list: { queryOptions: () => ({ which: 'zone' }), queryKey: () => [] },
			setStatus: { mutationOptions: () => ({}) },
		},
	}),
}))
vi.mock('@/components/type-dialogs', () => ({
	CreatePoiTypeDialog: () => null,
	CreateZoneTypeDialog: () => null,
}))

const [setSheetHeight, setPlacing] = [vi.fn(), vi.fn()]
const ws = () => ({ phoneSheet: { setSheetHeight }, poiPlacement: { setPlacing } })
vi.mock('../workspace-context', () => ({
	useOperationWorkspace: ws,
	useOptionalOperationWorkspace: ws,
}))
vi.mock('./use-phone-map', () => ({ usePhoneMap: () => true }))

const { PoiPanel } = await import('../poi-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((resolve) => i18n.on('initialized', resolve))
})
beforeEach(() => vi.clearAllMocks())

const poiTypes = [
	{ id: 'water', name: "Point d'eau", color: '#0369a1', icon: 'Droplets' },
	{ id: 'smoke', name: 'Fumée', color: '#dc2626', icon: 'Flame' },
] as PoiTypeRow[]
const zoneTypes = [
	{ id: 'search', name: 'Secteur de recherche', strokeColor: '#16a34a', strokeStyle: 'dashed' },
] as ZoneTypeRow[]
// The camera's center: on a phone, the middle of the map above the panel (use-map-bottom-inset).
const visibleCenter = { lat: 44.75, lon: 5.42 }

function panel(overrides: Partial<PoiPanelProps> = {}) {
	const props: PoiPanelProps = {
		operationId: 'op-1',
		poiTypes,
		zoneTypes,
		viewportCenter: visibleCenter,
		mapBounds: null,
		canManage: true,
		isReadOnlyViewer: false,
		drawModeActive: false,
		onStartZoneDraw: vi.fn(),
		onCancelZoneDraw: vi.fn(),
		onDeletePoi: vi.fn(),
		onAssignPoi: vi.fn(),
		onEditPoi: vi.fn(),
		onDeleteZone: vi.fn(),
		onEditZone: vi.fn(),
		onLocate: vi.fn(),
		...overrides,
	}
	return (
		<I18nextProvider i18n={i18n}>
			<PoiPanel {...props} />
		</I18nextProvider>
	)
}

describe('Points on a phone', () => {
	it('hides « Ajouter » from an Observateur, and greys it for who cannot write', () => {
		const { rerender } = render(panel({ isReadOnlyViewer: true, canManage: false }))
		expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
		rerender(panel({ canManage: false }))
		expect(screen.getByRole('button', { name: 'Ajouter' })).toHaveProperty('disabled', true)
	})

	it('adds a named point at the visible middle of the map, under the pin', () => {
		render(panel())
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
		expect(setSheetHeight).toHaveBeenCalledWith('medium')
		expect(setPlacing).toHaveBeenLastCalledWith(true)

		fireEvent.click(screen.getByRole('button', { name: 'Fumée' }))
		fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Fumée au col' } })
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter ici' }))

		expect(mutate).toHaveBeenCalledWith(
			{ operationId: 'op-1', name: 'Fumée au col', poiTypeId: 'smoke', ...visibleCenter },
			expect.anything(),
		)
		// Once created, the list comes back and the pin goes.
		act(() => mutate.mock.calls[0]?.[1].onSuccess({ id: 'poi-2' }))
		expect(screen.getByRole('button', { name: 'Ajouter' })).toBeTruthy()
		expect(setPlacing).toHaveBeenLastCalledWith(false)
	})

	it('puts the pin in the middle of the map above the panel', () => {
		render(<PhonePoiPin bottomInset={300} />)
		// Half of what the panel leaves: the browser writes it `calc(0.5 * (100% - 300px))`.
		expect(screen.getByTestId('phone-poi-pin').style.top).toMatch(/\(100% - 300px\)/)
	})

	it('draws a Zone from the same panel, then comes back to the list', () => {
		const onStartZoneDraw = vi.fn()
		const { rerender } = render(panel({ onStartZoneDraw }))
		fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
		fireEvent.click(screen.getByRole('button', { name: 'Zone' }))
		expect(setPlacing).toHaveBeenLastCalledWith(false) // no pin for a Zone
		fireEvent.click(screen.getByRole('button', { name: 'Dessiner' }))
		expect(onStartZoneDraw).toHaveBeenCalledWith('search')
		expect(setSheetHeight).toHaveBeenLastCalledWith('low')

		rerender(panel({ onStartZoneDraw, drawModeActive: true }))
		expect(screen.getByText('Touchez la carte à chaque sommet.')).toBeTruthy()
		rerender(panel({ onStartZoneDraw, drawModeActive: false }))
		expect(screen.getByRole('button', { name: 'Ajouter' })).toBeTruthy()
		expect(setSheetHeight).toHaveBeenLastCalledWith('medium')
	})

	it('frames the map on a touched line and shows its actions under it', () => {
		const onLocate = vi.fn()
		const onEditPoi = vi.fn()
		render(panel({ onLocate, onEditPoi }))
		fireEvent.click(screen.getByRole('button', { name: /Citerne de Sallières/ }))
		expect(onLocate).toHaveBeenCalledWith('poi', 'poi-1')
		const row = screen.getByTestId('phone-poi-row')
		expect(within(row).getByRole('button', { name: 'Assigner un Moyen' })).toBeTruthy()
		fireEvent.click(within(row).getByRole('button', { name: 'Modifier' }))
		expect(onEditPoi).toHaveBeenCalledWith(pois[0])
	})

	it('keeps the search and the other filters behind a button', () => {
		render(panel())
		expect(screen.queryByLabelText('Filtrer par nom…')).toBeNull()
		fireEvent.click(screen.getByRole('button', { name: 'Filtres' }))
		expect(screen.getByLabelText('Filtrer par nom…')).toBeTruthy()
	})
})
