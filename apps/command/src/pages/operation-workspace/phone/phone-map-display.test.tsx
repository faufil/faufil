import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MapSettingsControlProps } from '../map-display/map-settings-props'
import type { MapTerrain } from '../use-map-terrain'
import { PhoneCompass } from './phone-compass'
import { PhoneMapControls } from './phone-map-controls'

// « Affichage de la carte » and « 3D » on a phone: the desktop's panel with bigger targets, a
// round « 3D » button on top of the others, the relief in the panel while in 3D.

const navigationControl = vi.hoisted(() => vi.fn())
vi.mock('react-map-gl/maplibre', () => ({
	useMap: () => ({ current: { getBearing: () => 90, getPitch: () => 60, on() {}, off() {} } }),
	NavigationControl: (props: Record<string, unknown>) => {
		navigationControl(props)
		return null
	},
}))
vi.mock('../map-layers-count', () => ({
	useShownLayerCount: () => 0,
	LayersCountBadge: () => null,
}))
vi.mock('../map-layers-tree-section', () => ({ MapLayersTreeSection: () => null }))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})
beforeEach(() => localStorage.clear())

function terrainState(state: Partial<MapTerrain> = {}): MapTerrain {
	return {
		available: true,
		enabled: false,
		setEnabled: vi.fn(),
		switchTo2d: vi.fn(),
		exaggeration: 1.5,
		setExaggeration: vi.fn(),
		loading: false,
		shown3d: false,
		...state,
	}
}

function settingsWith(terrain: MapTerrain) {
	return {
		mapStyleId: 'streets',
		setMapStyleId: vi.fn(),
		trailSmoothingStepMinutes: 0,
		setTrailSmoothingStepMinutes: vi.fn(),
		showAssetLabels: true,
		setShowAssetLabels: vi.fn(),
		trailWindowMinutes: 30,
		setTrailWindowMinutes: vi.fn(),
		showPoiLabels: false,
		setShowPoiLabels: vi.fn(),
		terrain,
	} as unknown as MapSettingsControlProps
}

const wrap = (ui: ReactNode) => render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)
const mapRef = { current: null as MapRef | null }

function renderControls(terrain = terrainState(), measure = true) {
	const view = wrap(
		<PhoneMapControls
			mapRef={mapRef}
			bottomInset={300}
			operationId="op"
			settings={settingsWith(terrain)}
			measure={{ available: measure, active: false, toggle: vi.fn() }}
		/>,
	)
	const rerender = (next: MapTerrain) =>
		view.rerender(
			<I18nextProvider i18n={i18n}>
				<PhoneMapControls
					mapRef={mapRef}
					bottomInset={300}
					operationId="op"
					settings={settingsWith(next)}
					measure={{ available: measure, active: false, toggle: vi.fn() }}
				/>
			</I18nextProvider>,
		)
	return { rerender }
}

const openDisplay = () =>
	fireEvent.click(screen.getByRole('button', { name: 'Affichage de la carte' }))

// The column is laid out from the bottom up: the last button is the top one.
function buttonsTopDown() {
	const column = screen.getByTestId('phone-map-controls')
	return Array.from(column.querySelectorAll(':scope > button'))
		.reverse()
		.map((button) => button.getAttribute('aria-label'))
}

describe('the « 3D » button on a phone', () => {
	it('sits above the other buttons, « Mesurer » keeping its place below it', () => {
		renderControls()
		expect(buttonsTopDown()).toEqual([
			'Vue 3D',
			'Mesurer',
			'Affichage de la carte',
			'Calques',
			'Centrer sur ma position',
		])
	})

	it('is absent when the instance has no relief', () => {
		renderControls(terrainState({ available: false }))
		expect(screen.queryByTestId('map-3d-toggle')).toBeNull()
	})

	it('turns the 3D view on, is green while it shows, and a touch turns it off', () => {
		const setEnabled = vi.fn()
		const { rerender } = renderControls(terrainState({ setEnabled }))
		const button = () => screen.getByTestId('map-3d-toggle')
		expect(button().getAttribute('aria-pressed')).toBe('false')
		fireEvent.click(button())
		expect(setEnabled).toHaveBeenLastCalledWith(true)

		rerender(terrainState({ setEnabled, enabled: true, loading: true }))
		expect(button().getAttribute('aria-busy')).toBe('true')
		expect(button().getAttribute('aria-pressed')).toBe('false')

		rerender(terrainState({ setEnabled, enabled: true }))
		expect(button().getAttribute('aria-pressed')).toBe('true')
		expect(button().className).toContain('bg-primary')
		fireEvent.click(button())
		expect(setEnabled).toHaveBeenLastCalledWith(false)
	})
})

describe('« Affichage de la carte » on a phone', () => {
	it('opens from the bottom with the desktop sections, the map above left as it is', () => {
		renderControls()
		openDisplay()
		const panel = screen.getByTestId('phone-map-panel')
		expect(within(panel).getByRole('heading', { name: 'Affichage de la carte' })).toBeTruthy()
		expect(within(panel).getByRole('group', { name: 'Fond de carte' })).toBeTruthy()
		expect(within(panel).getByRole('switch', { name: 'Noms des Moyens' })).toBeTruthy()
		expect(within(panel).getByTestId('crew-display-shape')).toBeTruthy()
		expect(within(panel).getByRole('group', { name: 'Durée de la trainée' })).toBeTruthy()
		const backdrop = panel.previousElementSibling as HTMLElement
		expect(backdrop.className).not.toContain('bg-black')
	})

	it('keeps a basemap chosen on the phone', () => {
		renderControls()
		openDisplay()
		fireEvent.click(screen.getByTestId('map-display-basemap-positron'))
		expect(localStorage.getItem('faufil-map-style')).toBe('positron')
	})

	it('gives a finger 44 px: the segments and the switches', () => {
		renderControls()
		openDisplay()
		const panel = screen.getByTestId('phone-map-panel')
		for (const segment of within(panel).getAllByRole('button', { pressed: true })) {
			if (segment.closest('[role=group]')?.getAttribute('aria-label') === 'Fond de carte') continue
			expect(segment.className).toContain('h-11')
		}
		for (const toggle of within(panel).getAllByRole('switch')) {
			expect(toggle.className).toContain('after:-inset-y-[11px]')
		}
	})

	it('shows « Relief » only while the map is in 3D', () => {
		const setExaggeration = vi.fn()
		const { rerender } = renderControls(terrainState({ setExaggeration }))
		openDisplay()
		expect(screen.queryByTestId('map-display-relief')).toBeNull()

		rerender(terrainState({ setExaggeration, enabled: true, loading: true }))
		expect(screen.queryByTestId('map-display-relief')).toBeNull()

		rerender(terrainState({ setExaggeration, enabled: true }))
		const slider = screen.getByRole('slider', { name: /Relief/ })
		fireEvent.change(slider, { target: { value: '2' } })
		expect(setExaggeration).toHaveBeenCalledWith(2)
	})
})

describe('the compass on a phone', () => {
	it('puts the north back up without laying the 3D view flat', () => {
		wrap(<PhoneCompass />)
		expect(navigationControl).toHaveBeenCalled()
		expect(navigationControl.mock.lastCall?.[0]).not.toHaveProperty('visualizePitch')
	})
})
