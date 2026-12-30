import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MapView3dButtons } from './map-view-3d-control'
import type { MapTerrain } from './use-map-terrain'

const fr = createI18nInstance('fr')
const en = createI18nInstance('en')
beforeAll(async () => {
	for (const i18n of [fr, en]) {
		if (!i18n.isInitialized) await new Promise((resolve) => i18n.on('initialized', resolve))
	}
})

const terrain = (overrides: Partial<MapTerrain> = {}): MapTerrain => ({
	...{ available: true, enabled: false, setEnabled: vi.fn(), switchTo2d: vi.fn() },
	...{ exaggeration: 1, setExaggeration: vi.fn(), loading: false, shown3d: false, ...overrides },
})

function renderButtons(value: MapTerrain, i18n = fr) {
	const onRotate = vi.fn()
	render(
		<I18nextProvider i18n={i18n}>
			<MapView3dButtons terrain={value} onRotate={onRotate} />
		</I18nextProvider>,
	)
	return { onRotate }
}

describe('MapView3dButtons', () => {
	it('in 2D shows « 3D » alone, not pressed, and asks for the 3D view', () => {
		const value = terrain()
		renderButtons(value)
		const button = screen.getByRole('button', { name: 'Vue 3D' })
		expect(button.getAttribute('aria-pressed')).toBe('false')
		expect(button.textContent).toBe('3D')
		expect(screen.queryByRole('button', { name: 'Tourner la carte à gauche' })).toBeNull()
		fireEvent.click(button)
		expect(value.setEnabled).toHaveBeenCalledWith(true)
	})

	it('while the relief loads, shows a spinner, and a second click cancels', () => {
		const value = terrain({ enabled: true, loading: true })
		renderButtons(value)
		const button = screen.getByRole('button', { name: 'Vue 3D' })
		expect(button.getAttribute('aria-busy')).toBe('true')
		expect(button.getAttribute('aria-pressed')).toBe('false')
		expect(button.textContent).toBe('')
		expect(screen.queryByRole('button', { name: 'Régler le relief' })).toBeNull()
		fireEvent.click(button)
		expect(value.setEnabled).toHaveBeenCalledWith(false)
	})

	it('in 3D turns the map left and right', () => {
		const { onRotate } = renderButtons(terrain({ enabled: true, shown3d: true }))
		expect(screen.getByRole('button', { name: 'Vue 3D' }).getAttribute('aria-pressed')).toBe('true')
		fireEvent.click(screen.getByRole('button', { name: 'Tourner la carte à gauche' }))
		expect(onRotate).toHaveBeenLastCalledWith('left')
		fireEvent.click(screen.getByRole('button', { name: 'Tourner la carte à droite' }))
		expect(onRotate).toHaveBeenLastCalledWith('right')
	})

	it('opens « Relief » from ×1 to ×3 by steps of 0.5, closed by Escape', () => {
		const value = terrain({ enabled: true, shown3d: true, exaggeration: 2 })
		renderButtons(value)
		const trigger = screen.getByRole('button', { name: 'Régler le relief' })
		fireEvent.click(trigger)
		expect(trigger.getAttribute('aria-expanded')).toBe('true')
		expect(screen.getByText('×2')).toBeTruthy()
		const slider = screen.getByRole('slider', { name: /^Relief/ })
		expect(slider.getAttribute('min')).toBe('1')
		expect(slider.getAttribute('max')).toBe('3')
		expect(slider.getAttribute('step')).toBe('0.5')
		fireEvent.change(slider, { target: { value: '2.5' } })
		expect(value.setExaggeration).toHaveBeenCalledWith(2.5)
		fireEvent.keyDown(slider, { key: 'Escape' })
		expect(screen.queryByRole('slider')).toBeNull()
	})

	it('speaks English too', () => {
		renderButtons(terrain({ enabled: true, shown3d: true, exaggeration: 1.5 }), en)
		expect(screen.getByRole('button', { name: '3D view' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Rotate the map left' })).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Adjust the terrain' }))
		expect(screen.getByText('×1.5')).toBeTruthy()
	})
})
