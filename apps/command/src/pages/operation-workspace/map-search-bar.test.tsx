import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { PoiRow } from './dialogs'

// The Operation's own Moyens and POIs come before the geocoded places: « citerne »
// must not bury the Operation's Citerne under places from all over France.
const PLACES = [
	{ label: 'Citerne, Ardèche', context: 'France', lat: 44.7, lon: 4.5 },
	{ label: 'Rue de la Citerne', context: 'Lyon', lat: 45.7, lon: 4.8 },
]

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: PLACES, isFetching: false }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ geocode: { search: { queryOptions: () => ({}) } } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { MapSearchBar } = await import('./map-search-bar')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const POI = { id: 'poi-1', name: 'Citerne de Sallières', lat: 44.76, lon: 4.12 } as PoiRow

function renderBar() {
	render(
		<I18nextProvider i18n={i18n}>
			<MapSearchBar
				operationId="op-1"
				moyens={[{ id: 'asset-1', name: 'Camion citerne', lat: 44.75, lon: 4.1 }]}
				pois={[POI]}
				canAddPoi
				getFocus={() => undefined}
				onFlyTo={vi.fn()}
				onSelectMoyen={vi.fn()}
				onSelectPoi={vi.fn()}
				onAddPlaceAsPoi={vi.fn()}
			/>
		</I18nextProvider>,
	)
	fireEvent.change(screen.getByRole('combobox'), { target: { value: 'citerne' } })
}

describe('MapSearchBar', () => {
	it('lists the Operation Moyens and POIs above every place', () => {
		renderBar()
		const labels = screen.getAllByRole('option').map((option) => option.textContent ?? '')
		expect(labels).toHaveLength(4)
		expect(labels[0]).toContain('Camion citerne')
		expect(labels[1]).toContain('Citerne de Sallières')
		expect(labels[2]).toContain('Citerne, Ardèche')
		expect(labels[3]).toContain('Rue de la Citerne')
	})

	it('starts keyboard selection on the first Operation result', () => {
		renderBar()
		const [first] = screen.getAllByRole('option')
		expect(first?.getAttribute('aria-selected')).toBe('true')
		fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
		expect(screen.getAllByRole('option')[1]?.getAttribute('aria-selected')).toBe('true')
	})
})
