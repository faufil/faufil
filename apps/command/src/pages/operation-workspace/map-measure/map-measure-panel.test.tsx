import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { MarkerEvent } from 'react-map-gl/maplibre'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { useAssetMarkerPointer } from '../use-asset-marker-pointer'
import { MapMeasureControls } from './map-measure-panel'
import { type MeasureSummary, type PlacedPoint, measureSummary, placePoints } from './measure-model'
import { MeasurePickContext } from './measure-pick-context'
import type { MapMeasure } from './use-map-measure'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const placed: PlacedPoint[] = placePoints(
	[
		{ kind: 'poi', id: 'local' },
		{ kind: 'map', lat: 44.73, lon: 5.4 },
	],
	{ asset: () => undefined, poi: () => ({ lat: 44.75, lon: 5.37, name: 'Local' }) },
)

function measure(overrides: Partial<MapMeasure> = {}): MapMeasure {
	return {
		available: true,
		active: true,
		mode: 'crow',
		setMode: vi.fn(),
		placed,
		summary: measureSummary('crow', placed, null),
		...{ toggle: vi.fn(), start: vi.fn(), close: vi.fn(), add: vi.fn() },
		pick: vi.fn(),
		addMapPoint: vi.fn(),
		removeLast: vi.fn(),
		clear: vi.fn(),
		...overrides,
	}
}

function renderControls(value: MapMeasure) {
	return render(
		<I18nextProvider i18n={i18n}>
			<MapMeasureControls measure={value} />
		</I18nextProvider>,
	)
}

describe('MapMeasureControls', () => {
	it('shows nothing where « Mesurer » is not offered', () => {
		renderControls(measure({ available: false, active: false }))
		expect(screen.queryByTestId('map-measure-trigger')).toBeNull()
	})

	it('shows the button pressed and the Distance tab only', () => {
		renderControls(measure())
		expect(screen.getByRole('button', { name: 'Mesurer' }).getAttribute('aria-pressed')).toBe(
			'true',
		)
		expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Distance'])
	})

	it('invites to click while empty', () => {
		renderControls(measure({ placed: [], summary: measureSummary('crow', [], null) }))
		expect(screen.getByText('Cliquer sur la carte ou sur un moyen.')).toBeTruthy()
	})

	it('lists the points with their names and each leg', () => {
		renderControls(measure())
		const list = screen.getByTestId('map-measure-points')
		expect(list.textContent).toContain('Local')
		expect(list.textContent).toContain('Point 2')
		expect(screen.getByTestId('map-measure-total').textContent).toMatch(/km$/)
	})

	it('switches mode, removes the last point and clears from its buttons', () => {
		const value = measure()
		renderControls(value)
		fireEvent.click(screen.getByRole('button', { name: 'À pied' }))
		expect(value.setMode).toHaveBeenCalledWith('foot')
		fireEvent.click(screen.getByRole('button', { name: /Dernier point/ }))
		expect(value.removeLast).toHaveBeenCalled()
		fireEvent.click(screen.getByRole('button', { name: 'Effacer' }))
		expect(value.clear).toHaveBeenCalled()
	})

	it('shows the road time, and « Au moins » with a leg without a path', () => {
		const routed: MeasureSummary = {
			...measure().summary,
			totalMeters: 6300,
			totalSeconds: 65 * 60,
		}
		const { unmount } = renderControls(measure({ mode: 'car', summary: routed }))
		expect(screen.getByTestId('map-measure-total').textContent).toContain('6,3 km1 h 05')
		unmount()

		renderControls(
			measure({ mode: 'foot', summary: measureSummary('foot', placed, { status: 'not_found' }) }),
		)
		expect(screen.getByTestId('map-measure-total').textContent).toMatch(/^Au moins/)
		expect(screen.getByTestId('map-measure-points').textContent).toContain('Aucun chemin')
	})

	it('says when the route service is down', () => {
		const summary = measureSummary('foot', placed, { status: 'unavailable' })
		renderControls(measure({ mode: 'foot', summary }))
		expect(screen.getByText('Itinéraire indisponible')).toBeTruthy()
	})
})

describe('a Moyen marker while « Mesurer » is open', () => {
	const props = {
		asset: undefined,
		selected: false,
		onOpenAssetMenu: vi.fn(),
		onOpenGroupMenu: vi.fn(),
		onClosePoiMenu: vi.fn(),
	}
	const event = {
		originalEvent: { stopPropagation: vi.fn() },
	} as unknown as MarkerEvent<MouseEvent>

	it('adds a point snapped to it instead of selecting it', () => {
		const pick = vi.fn()
		const onToggleSelect = vi.fn()
		const wrapper = ({ children }: { children: ReactNode }) => (
			<MeasurePickContext.Provider value={pick}>{children}</MeasurePickContext.Provider>
		)
		const { result } = renderHook(() => useAssetMarkerPointer('a1', { ...props, onToggleSelect }), {
			wrapper,
		})
		act(() => result.current.handleClick(event))
		expect(pick).toHaveBeenCalledWith({ kind: 'asset', id: 'a1' })
		expect(onToggleSelect).not.toHaveBeenCalled()
	})

	it('selects it as before when « Mesurer » is closed', () => {
		const onToggleSelect = vi.fn()
		const { result } = renderHook(() => useAssetMarkerPointer('a1', { ...props, onToggleSelect }))
		act(() => result.current.handleClick(event))
		expect(onToggleSelect).toHaveBeenCalledWith('a1')
	})
})
