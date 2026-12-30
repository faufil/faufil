import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadCrewDisplay } from '@/lib/crew-display-preference'
import { loadShowPositionEstimate } from '@/lib/position-estimate-preference'

import { MapControls } from '../phone/phone-map-switch'
import { useMapDisplayPreferences } from '../use-map-display-preferences'
import type { MapTerrain } from '../use-map-terrain'

// « Affichage de la carte » on the desktop: stays open on the map, one panel at a time,
// « Rétablir » only when something differs from the defaults.

vi.mock('../map-layers-popover', () => ({
	MapLayersPopover: (props: { onOpen?: () => void }) => (
		<button type="button" onClick={props.onOpen}>
			Calques
		</button>
	),
}))

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})
beforeEach(() => localStorage.clear())

const terrain = {} as MapTerrain

function Controls({ measure }: { measure: { active: boolean; toggle: () => void } }) {
	const preferences = useMapDisplayPreferences()
	return (
		<MapControls
			phone={false}
			mapRef={createRef<MapRef>()}
			operationId="op"
			settings={{ ...preferences, terrain }}
			measure={{ available: true, ...measure }}
		/>
	)
}

function renderControls(measure = { active: false, toggle: vi.fn() }) {
	const view = render(
		<I18nextProvider i18n={i18n}>
			<Controls measure={measure} />
		</I18nextProvider>,
	)
	const rerender = (next: typeof measure) =>
		view.rerender(
			<I18nextProvider i18n={i18n}>
				<Controls measure={next} />
			</I18nextProvider>,
		)
	return { rerender }
}

const open = () => fireEvent.click(screen.getByTestId('map-settings-trigger'))
const panel = () => screen.queryByTestId('map-display-panel')

describe('« Affichage de la carte »', () => {
	it('names each basemap and keeps a choice after reload', () => {
		renderControls()
		open()
		const group = screen.getByRole('group', { name: 'Fond de carte' })
		const names = Array.from(group.querySelectorAll('button')).map((b) => b.textContent)
		expect(names).toEqual([
			'Rues',
			'Sobre',
			'Nuit',
			'Satellite',
			'Topo',
			'Plan IGN',
			'Ortho IGN',
			'Humanitaire',
		])
		expect(screen.getByRole('button', { name: 'Sobre' }).getAttribute('aria-pressed')).toBe('true')
		fireEvent.click(screen.getByRole('button', { name: 'Topo' }))
		expect(localStorage.getItem('faufil-map-style')).toBe('topo')
		expect(panel()).not.toBeNull()
	})

	it('stays open when the map is clicked, closes with its button, the cross or Escape', () => {
		renderControls()
		open()
		fireEvent.pointerDown(document.body)
		fireEvent.mouseDown(document.body)
		expect(panel()).not.toBeNull()

		open()
		expect(panel()).toBeNull()

		open()
		fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
		expect(panel()).toBeNull()

		open()
		fireEvent.keyDown(document.body, { key: 'Escape' })
		expect(panel()).toBeNull()
	})

	it('shows « Rétablir » once a setting differs, and puts every one back', () => {
		renderControls()
		open()
		expect(screen.queryByRole('button', { name: 'Rétablir' })).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'Nuit' }))
		fireEvent.click(screen.getByRole('switch', { name: 'Noms des Moyens' }))
		fireEvent.click(screen.getByRole('switch', { name: 'Position estimée' }))
		fireEvent.click(screen.getByRole('button', { name: 'Point' }))
		fireEvent.click(screen.getByRole('button', { name: '24 h' }))
		const smoothing = screen.getByRole('group', { name: 'Lissage de la trainée' })
		fireEvent.click(within(smoothing).getByRole('button', { name: '5 min' }))
		expect(localStorage.getItem('faufil-map-show-asset-labels')).toBe('false')
		expect(loadShowPositionEstimate(localStorage)).toBe(true)
		expect(loadCrewDisplay(localStorage)).toBe('point')

		fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }))
		expect(screen.queryByRole('button', { name: 'Rétablir' })).toBeNull()
		expect(screen.getByRole('button', { name: 'Sobre' }).getAttribute('aria-pressed')).toBe('true')
		expect(localStorage.getItem('faufil-map-style')).toBe('positron')
		expect(localStorage.getItem('faufil-map-show-asset-labels')).toBe('true')
		expect(localStorage.getItem('faufil-map-trail-window')).toBe('120')
		expect(localStorage.getItem('faufil-map-trail-smoothing')).toBe('0')
		expect(loadShowPositionEstimate(localStorage)).toBe(false)
		expect(loadCrewDisplay(localStorage)).toBe('shape')
	})

	it('never opens over « Mesurer » or « Calques »', () => {
		const toggle = vi.fn()
		const { rerender } = renderControls({ active: true, toggle })
		open()
		expect(toggle).toHaveBeenCalledOnce()
		expect(panel()).not.toBeNull()

		act(() => rerender({ active: false, toggle }))
		expect(panel()).not.toBeNull()
		act(() => rerender({ active: true, toggle }))
		expect(panel()).toBeNull()

		act(() => rerender({ active: false, toggle }))
		open()
		fireEvent.click(screen.getByRole('button', { name: 'Calques' }))
		expect(panel()).toBeNull()
	})
})
