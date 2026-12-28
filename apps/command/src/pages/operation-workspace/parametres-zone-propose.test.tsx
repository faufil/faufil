import type { OperationPerimeter } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

// « Proposer un cadre » and a Membre facing an Operation with no Périmètre. The rest
// of the card is in parametres-zone-section.test.tsx, drawing on the map in
// e2e/perimeter-draw-on-map.spec.ts. The map can't run in jsdom: a stand-in shows the frame
// it is handed.
const update = vi.fn(async (_input: { id: string; perimeter: OperationPerimeter | null }) => ({}))
// Float noise, as positions arrive: the proposal must come out rounded.
const POINTS = [
	{ lat: 44.700000000000003, lon: 5.300000000000001 },
	{ lat: 44.81, lon: 5.46 },
]

vi.mock('@tanstack/react-router', () => ({ useBlocker: () => ({ status: 'idle' }) }))
vi.mock('./perimeter-map-editor', () => ({
	PerimeterMapEditor: ({ perimeter }: { perimeter: OperationPerimeter | null }) => (
		<output data-testid="map-frame">{perimeter ? JSON.stringify(perimeter) : 'none'}</output>
	),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		position: {
			listCurrent: {
				queryOptions: () => ({ queryKey: ['positions'], queryFn: async () => POINTS }),
			},
		},
		poi: { list: { queryOptions: () => ({ queryKey: ['pois'], queryFn: async () => [] }) } },
		operation: {
			update: {
				mutationOptions: (o: object) => ({
					...o,
					mutationFn: (input: { id: string; perimeter: OperationPerimeter | null }) =>
						update(input),
				}),
			},
			get: { queryKey: () => ['operation.get'] },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { ZoneSection } = await import('./parametres-zone-section')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => update.mockClear())

function renderSection(editable: boolean) {
	const operation = {
		id: 'op-1',
		status: 'ACTIVE',
		perimeter: null,
		dangerousPoiAvoidanceRadiusMeters: 0,
	} as unknown as OperationRow
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<ZoneSection operation={operation} editable={editable} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

const decimals = (value: number) => (String(value).split('.')[1] ?? '').length

describe('Proposer un cadre', () => {
	it('frames the Moyens with a margin, rounded, shows it on the map, and saves it', async () => {
		renderSection(true)
		const propose = screen.getByRole('button', { name: 'Proposer un cadre' })
		await waitFor(() => expect(propose).toHaveProperty('disabled', false))

		fireEvent.click(propose)
		expect(screen.getByText('Modifié')).toBeTruthy()
		const shown = JSON.parse(
			screen.getByTestId('map-frame').textContent ?? '',
		) as OperationPerimeter
		fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

		await waitFor(() => expect(update).toHaveBeenCalledWith({ id: 'op-1', perimeter: shown }))
		for (const value of Object.values(shown)) expect(decimals(value)).toBeLessThanOrEqual(5)
		// Around both points, with a margin under a tenth of a degree.
		expect(shown.west).toBeLessThan(5.3)
		expect(shown.west).toBeGreaterThan(5.2)
		expect(shown.east).toBeGreaterThan(5.46)
		expect(shown.east).toBeLessThan(5.56)
		expect(shown.south).toBeLessThan(44.7)
		expect(shown.south).toBeGreaterThan(44.6)
		expect(shown.north).toBeGreaterThan(44.81)
		expect(shown.north).toBeLessThan(44.91)
	})
})

describe('A Membre who may not change the Périmètre', () => {
	it('reads that none is set, with nothing to set one', async () => {
		renderSection(false)

		expect(screen.getByText('Aucun périmètre défini pour cette Opération.')).toBeTruthy()
		expect((await screen.findByTestId('map-frame')).textContent).toBe('none')
		for (const name of ['Proposer un cadre', 'Enregistrer', 'Retirer']) {
			expect(screen.queryByRole('button', { name })).toBeNull()
		}
	})
})
