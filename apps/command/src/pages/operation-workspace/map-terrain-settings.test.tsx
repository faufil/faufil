import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { MapTerrainSettings } from './map-terrain-settings'
import type { MapTerrain } from './use-map-terrain'

const i18n = createI18nInstance('en')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((resolve) => i18n.on('initialized', resolve))
})

const terrain = (overrides: Partial<MapTerrain> = {}): MapTerrain => ({
	...{ available: true, enabled: false, setEnabled: vi.fn(), switchTo2d: vi.fn() },
	...{ exaggeration: 1, setExaggeration: vi.fn(), shown3d: false, ...overrides },
})

function renderSettings(value: MapTerrain) {
	render(
		<I18nextProvider i18n={i18n}>
			<MapTerrainSettings terrain={value} />
		</I18nextProvider>,
	)
}

describe('MapTerrainSettings', () => {
	it('shows the exaggeration only once 3D is ticked', () => {
		const value = terrain()
		renderSettings(value)
		expect(screen.queryByRole('slider')).toBeNull()
		fireEvent.click(screen.getByLabelText('3D'))
		expect(value.setEnabled).toHaveBeenCalledWith(true)
	})

	it('moves from ×1 to ×3 in steps of 0.5', () => {
		const value = terrain({ enabled: true, exaggeration: 1.5 })
		renderSettings(value)
		const slider = screen.getByRole('slider', { name: /Terrain exaggeration/ })
		expect(slider.getAttribute('min')).toBe('1')
		expect(slider.getAttribute('max')).toBe('3')
		expect(slider.getAttribute('step')).toBe('0.5')
		expect(slider.getAttribute('aria-valuetext')).toBe('×1.5')
		fireEvent.change(slider, { target: { value: '2' } })
		expect(value.setExaggeration).toHaveBeenCalledWith(2)
	})

	it('has no « 3D » box when the instance turned 3D off', () => {
		renderSettings(terrain({ available: false }))
		expect(screen.queryByRole('checkbox')).toBeNull()
	})
})
