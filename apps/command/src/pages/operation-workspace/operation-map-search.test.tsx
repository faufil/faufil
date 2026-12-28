import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { PoiRow } from './dialogs'

// On the desktop, choosing a Moyen, a POI or a place frames the map on it and folds the
// search back into its button; « Ajouter en POI » folds it too.
const PLACE = { label: 'Citerne, Ardèche', context: 'France', lat: 44.7, lon: 4.5 }

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: [PLACE], isFetching: false }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ geocode: { search: { queryOptions: () => ({}) } } }),
}))

const { I18nextProvider } = await import('react-i18next')
const { OperationMapSearch } = await import('./operation-map-search')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const POI = { id: 'poi-1', name: 'Citerne de Sallières', lat: 44.76, lon: 4.12 } as PoiRow
const OPEN = 'Rechercher sur la carte'

async function openAndType() {
	const handlers = {
		onFlyTo: vi.fn(),
		onSelectMoyen: vi.fn(),
		onSelectPoi: vi.fn(),
		onAddPlaceAsPoi: vi.fn(),
	}
	render(
		<I18nextProvider i18n={i18n}>
			<div>
				<OperationMapSearch
					phone={false}
					besideMeasure={false}
					operationId="op-1"
					moyens={[{ id: 'asset-1', name: 'Camion citerne', lat: 44.75, lon: 4.1 }]}
					pois={[POI]}
					canAddPoi
					getFocus={() => undefined}
					{...handlers}
				/>
			</div>
		</I18nextProvider>,
	)
	const user = userEvent.setup()
	await user.click(screen.getByRole('button', { name: OPEN }))
	await user.keyboard('citerne')
	return { user, handlers }
}

function expectFolded() {
	expect(screen.queryByRole('combobox')).toBeNull()
	expect(screen.getByRole('button', { name: OPEN })).toBeTruthy()
}

describe('OperationMapSearch on the desktop', () => {
	it('frames a chosen Moyen and folds', async () => {
		const { user, handlers } = await openAndType()
		await user.click(screen.getByRole('button', { name: /Camion citerne/ }))
		expect(handlers.onFlyTo).toHaveBeenCalledWith(44.75, 4.1)
		expect(handlers.onSelectMoyen).toHaveBeenCalledWith('asset-1')
		expectFolded()
	})

	it('frames a chosen POI and folds', async () => {
		const { user, handlers } = await openAndType()
		await user.click(screen.getByRole('button', { name: /Citerne de Sallières/ }))
		expect(handlers.onSelectPoi).toHaveBeenCalledWith(POI)
		expectFolded()
	})

	it('frames a chosen place and folds', async () => {
		const { user, handlers } = await openAndType()
		await user.click(screen.getByRole('button', { name: /Citerne, Ardèche/ }))
		expect(handlers.onFlyTo).toHaveBeenCalledWith(44.7, 4.5)
		expectFolded()
	})

	it('folds after « Ajouter en POI »', async () => {
		const { user, handlers } = await openAndType()
		await user.click(screen.getByRole('button', { name: 'Ajouter en POI' }))
		expect(handlers.onAddPlaceAsPoi).toHaveBeenCalledWith('Citerne, Ardèche', 44.7, 4.5)
		expectFolded()
	})

	it('chooses with Enter from the keyboard and folds', async () => {
		const { user, handlers } = await openAndType()
		await user.keyboard('{Enter}')
		expect(handlers.onSelectMoyen).toHaveBeenCalledWith('asset-1')
		expectFolded()
	})
})
