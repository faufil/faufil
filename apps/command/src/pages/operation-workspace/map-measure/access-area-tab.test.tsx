import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type AccessAreasResult, areaProgress, areaRows } from './access-area-model'
import { AccessAreaTab } from './access-area-tab'
import type { BetweenAsset } from './between-assets-model'
import type { AccessAreas } from './use-access-areas'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const now = Date.now()
const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false, profile: 'pedestrian' },
	{ id: 'b', name: '4x4 Die', lat: 44.75, lon: 5.37, stale: false, profile: 'vehicle' },
	{
		id: 'c',
		name: 'Guet Justin',
		lat: 44.7,
		lon: 5.4,
		stale: true,
		seenAt: new Date(now - 600_000),
		profile: 'pedestrian',
	},
	{ id: 'd', name: 'Drone de veille', lat: 44.705, lon: 5.4, stale: false, profile: 'aerial' },
]

function areas(checked: string[], result: AccessAreasResult | null = null): AccessAreas {
	const rows = areaRows(assets, new Set(checked), result)
	return {
		...{ minutes: [5, 15], pickMinutes: vi.fn(), rows, first: new Set<string>() },
		progress: areaProgress(rows),
		...{ toggle: vi.fn(), checkOnly: vi.fn(), allChecked: false },
		...{ checkAll: vi.fn(), uncheckAll: vi.fn(), follow: true, setFollow: vi.fn() },
		...{ result, fresh: true, contourId: null, onlyLargest: false },
		...{ rings: new Map(), hoveredAssetId: null, onHoverAsset: vi.fn(), now },
	}
}

const renderTab = (value: AccessAreas) =>
	render(
		<I18nextProvider i18n={i18n}>
			<AccessAreaTab areas={value} />
		</I18nextProvider>,
	)

const row = (name: string) => screen.getByText(name).closest('label') as HTMLElement

describe('AccessAreaTab', () => {
	it('shows the chosen durations, and passes a click on another', () => {
		const value = areas([])
		renderTab(value)
		expect(screen.getByTestId('map-measure-area-minutes-5').getAttribute('aria-pressed')).toBe(
			'true',
		)
		expect(screen.getByTestId('map-measure-area-minutes-10').getAttribute('aria-pressed')).toBe(
			'false',
		)
		fireEvent.click(screen.getByTestId('map-measure-area-minutes-30'))
		expect(value.pickMinutes).toHaveBeenCalledWith(30)
	})

	it('reads « À pied », « Véhicule », « Vu il y a … » and disables the drone', () => {
		renderTab(areas(['c']))
		expect(within(row('Binôme Laval')).getByText('À pied').getAttribute('title')).toBe(
			'Pente non comptée',
		)
		expect(within(row('4x4 Die')).getByText('Véhicule')).toBeTruthy()
		expect(within(row('Guet Justin')).getByText(/Vu il y a/)).toBeTruthy()
		expect(within(row('Drone de veille')).getByText("Pas d'itinéraire")).toBeTruthy()
		const drone = within(row('Drone de veille')).getByRole('checkbox') as HTMLInputElement
		expect(drone.disabled).toBe(true)
	})

	it('counts the zones back, and says « Indisponible » for a failed one', () => {
		const result = {
			assets: [
				{ assetId: 'a', status: 'ok', areas: [{ minutes: 15, status: 'pending' }] },
				{ assetId: 'b', status: 'ok', areas: [{ minutes: 15, status: 'unavailable' }] },
			],
			unions: [],
		} as unknown as AccessAreasResult
		renderTab(areas(['a', 'b'], result))
		expect(screen.getByTestId('map-measure-area-count').textContent).toBe('2 moyens · 1 sur 2')
		expect(within(row('4x4 Die')).getByText('Indisponible')).toBeTruthy()
	})

	it('ticks a Moyen, « Tout cocher » and « Suivre les moyens »', () => {
		const value = areas([])
		renderTab(value)
		fireEvent.click(within(row('4x4 Die')).getByRole('checkbox'))
		expect(value.toggle).toHaveBeenCalledWith('b')
		fireEvent.click(screen.getByText('Tout cocher'))
		expect(value.checkAll).toHaveBeenCalled()
		fireEvent.click(screen.getByTestId('map-measure-area-follow'))
		expect(value.setFollow).toHaveBeenCalledWith(false)
	})

	it('hovering a row puts its Moyen forward', () => {
		const value = areas(['a'])
		renderTab(value)
		fireEvent.mouseEnter(row('Binôme Laval'))
		expect(value.onHoverAsset).toHaveBeenCalledWith('a')
	})
})
