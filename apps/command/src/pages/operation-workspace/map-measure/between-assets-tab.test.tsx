import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type BetweenAsset, betweenSummary, drawnPairs } from './between-assets-model'
import { MapMeasureControls } from './map-measure-panel'
import { measureSummary } from './measure-model'
import type { MeasureTab, MeasureView } from './measure-tab'
import type { BetweenAssets } from './use-between-assets'

const i18n = createI18nInstance('fr')
const ALL = { target: { kind: 'all' }, pois: [] } as unknown as BetweenAssets['toward']

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false },
	{ id: 'b', name: 'Drone de veille', lat: 44.705, lon: 5.4, stale: false },
	{ id: 'c', name: '4x4 Die', lat: 44.75, lon: 5.37, stale: true, seenAt: new Date() },
]

function between(overrides: Partial<BetweenAssets> = {}): BetweenAssets {
	return {
		mode: 'crow',
		setMode: vi.fn(),
		assets,
		nearest: betweenSummary('crow', assets, null).nearest,
		pairs: drawnPairs(assets),
		...{ hovered: null, tooMany: false, hoveredAssetId: null, toward: ALL, matrix: null },
		...{ onHoverAsset: vi.fn(), onSelectAsset: vi.fn(), scope: null },
		...overrides,
	}
}

function view(tab: MeasureTab, value = between()): MeasureView {
	return {
		available: true,
		active: true,
		mode: 'crow',
		setMode: vi.fn(),
		placed: [],
		summary: measureSummary('crow', [], null),
		...{ toggle: vi.fn(), start: vi.fn(), close: vi.fn(), add: vi.fn() },
		pick: null,
		addMapPoint: vi.fn(),
		removeLast: vi.fn(),
		clear: vi.fn(),
		tab,
		setTab: vi.fn(),
		between: value,
	}
}

function renderView(value: MeasureView) {
	return render(
		<I18nextProvider i18n={i18n}>
			<MapMeasureControls measure={value} />
		</I18nextProvider>,
	)
}

describe('« Entre moyens »', () => {
	it('switches tab from the tab list', () => {
		const value = view('distance')
		renderView(value)
		fireEvent.click(screen.getByRole('tab', { name: /Entre moyens/ }))
		expect(value.setTab).toHaveBeenCalledWith('between')
	})

	it('lists the nearest of each Moyen, the nearest pairs first', () => {
		renderView(view('between'))
		const rows = screen.getAllByTestId('map-measure-nearest').map((row) => row.textContent)
		expect(rows[0]).toMatch(/^Binôme Laval → Drone de veille\s*\d+ m$/)
		expect(rows).toHaveLength(3)
	})

	it('greys a value from a position that is no longer up to date', () => {
		renderView(view('between'))
		const stale = screen.getAllByTestId('map-measure-nearest').at(-1)
		expect(stale?.querySelector('[title]')?.getAttribute('title')).toMatch(/^Vu il y a/)
	})

	it('shows the hovered Moyen’s lines from the list', () => {
		const value = between()
		renderView(view('between', value))
		const [first] = screen.getAllByTestId('map-measure-nearest')
		fireEvent.mouseEnter(first as HTMLElement)
		expect(value.onHoverAsset).toHaveBeenCalledWith('a')
		fireEvent.mouseLeave(first as HTMLElement)
		expect(value.onHoverAsset).toHaveBeenLastCalledWith(null)
	})

	it('shows a Moyen’s lines from the keyboard', () => {
		const value = between()
		renderView(view('between', value))
		const [first] = screen.getAllByTestId('map-measure-nearest')
		;(first as HTMLElement).focus()
		expect(value.onHoverAsset).toHaveBeenCalledWith('a')
		fireEvent.blur(first as HTMLElement)
		expect(value.onHoverAsset).toHaveBeenLastCalledWith(null)
	})

	it('lets go of the hovered Moyen when the panel closes', () => {
		const value = between()
		const { unmount } = renderView(view('between', value))
		unmount()
		expect(value.onHoverAsset).toHaveBeenLastCalledWith(null)
	})

	it('switches to travel time', () => {
		const value = between()
		renderView(view('between', value))
		fireEvent.click(screen.getByRole('button', { name: 'Temps de trajet' }))
		expect(value.setMode).toHaveBeenCalledWith('travel')
	})

	it('says « Pas d’itinéraire » for a drone in travel time', () => {
		const matrix = { assetIds: ['a', 'b'], rows: [{ status: 'no_profile' as const }] }
		const two = assets.slice(0, 2)
		const nearest = betweenSummary('travel', two, matrix).nearest
		renderView(view('between', between({ mode: 'travel', assets: two, nearest })))
		expect(screen.getByText("Pas d'itinéraire")).toBeTruthy()
	})

	it('asks for two Moyens on the map', () => {
		renderView(view('between', between({ assets: assets.slice(0, 1), nearest: [] })))
		expect(screen.getByText('Placer au moins deux moyens sur la carte.')).toBeTruthy()
	})
})
