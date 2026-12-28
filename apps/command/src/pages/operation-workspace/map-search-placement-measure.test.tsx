import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
	MAP_SEARCH_LEFT_GUTTER_BESIDE_MEASURE_PX as BESIDE_MEASURE,
	MAP_SEARCH_LEFT_GUTTER_PX as LEFT,
	MapSearchPlacement,
	MAP_SEARCH_RIGHT_GUTTER_PX as RIGHT,
	mapSearchMode,
} from './map-search-placement'

// « Mesurer » adds a third button left of the map search button where it is offered;
// elsewhere (Rejeu, lien public, Opération close, Observateur) the search sits right of Calques.

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => vi.restoreAllMocks())

function searchButtonLeft(besideMeasure: boolean | undefined, width: number) {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
		width,
		height: 600,
	} as DOMRect)
	const { unmount } = render(
		<I18nextProvider i18n={i18n}>
			<MapSearchPlacement besideMeasure={besideMeasure}>
				{() => <input aria-label="search input" />}
			</MapSearchPlacement>
		</I18nextProvider>,
	)
	const left = screen.getByRole('button', { name: 'Rechercher sur la carte' }).parentElement?.style
		.left
	unmount()
	return left
}

describe('the map search beside « Mesurer »', () => {
	it('counts the « Mesurer » button only when it is there', () => {
		expect(mapSearchMode(LEFT + 192 + RIGHT)).toBe('beside')
		expect(mapSearchMode(LEFT + 192 + RIGHT, BESIDE_MEASURE)).toBe('across')
		expect(mapSearchMode(BESIDE_MEASURE + 192 + RIGHT, BESIDE_MEASURE)).toBe('beside')
	})

	it.each([300, 1200])('sits right of « Mesurer » if offered, else of Calques (%ipx)', (width) => {
		expect(searchButtonLeft(true, width)).toBe(`${BESIDE_MEASURE}px`)
		expect(searchButtonLeft(undefined, width)).toBe(`${LEFT}px`)
	})
})
