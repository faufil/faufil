import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
	MAP_SEARCH_LEFT_GUTTER_PX as LEFT,
	MapSearchPlacement,
	MAP_SEARCH_RIGHT_GUTTER_PX as RIGHT,
	mapSearchMode,
} from './map-search-placement'

// The map search starts as a button beside the top-left buttons, at every width. A click
// opens the field in its place (beside the buttons), or across the top of a map with under 12rem
// of free strip before the zoom. Opening and folding: map-search-placement-fold.test.tsx.

const i18n = createI18nInstance('fr')
const OPEN = 'Rechercher sur la carte'

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(async () => {
	vi.restoreAllMocks()
	await i18n.changeLanguage('fr')
})

function renderOnMapOfWidth(width: number) {
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
		width,
		height: 600,
	} as DOMRect)
	return render(
		<I18nextProvider i18n={i18n}>
			<MapSearchPlacement>{() => <input aria-label="search input" />}</MapSearchPlacement>
		</I18nextProvider>,
	)
}

function searchRoot() {
	return screen.getByLabelText('search input').parentElement as HTMLElement
}

describe('mapSearchMode', () => {
	it('opens beside the buttons while 12rem fit before the zoom', () => {
		expect(mapSearchMode(LEFT + 192 + RIGHT)).toBe('beside')
		expect(mapSearchMode(1200)).toBe('beside')
	})

	it('opens across the map below 12rem of free strip', () => {
		expect(mapSearchMode(LEFT + 191 + RIGHT)).toBe('across')
	})
})

describe('MapSearchPlacement', () => {
	it.each([300, 900, 1600])('shows only the button on arrival (%ipx map)', (width) => {
		renderOnMapOfWidth(width)
		expect(screen.queryByLabelText('search input')).toBeNull()
		expect(screen.getByRole('button', { name: OPEN })).toBeTruthy()
	})

	it('opens beside the buttons on a wide map, at most 22rem and short of the zoom', async () => {
		const user = userEvent.setup()
		renderOnMapOfWidth(900)
		await user.click(screen.getByRole('button', { name: OPEN }))
		expect(searchRoot().style.left).toBe(`${LEFT}px`)
		// JSDOM drops the calc() inside min().
		expect(searchRoot().style.width.replace('calc(', '')).toMatch(
			new RegExp(`^min\\(22rem, 100% - ${LEFT + RIGHT}px\\)+$`),
		)
	})

	it('opens across the whole top of a narrow map', async () => {
		const user = userEvent.setup()
		renderOnMapOfWidth(300)
		await user.click(screen.getByRole('button', { name: OPEN }))
		expect(searchRoot().className).toContain('inset-x-4')
		expect(searchRoot().style.left).toBe('')
	})

	it('names the search button in English', async () => {
		await i18n.changeLanguage('en')
		renderOnMapOfWidth(900)
		expect(screen.getByRole('button', { name: 'Search the map' })).toBeTruthy()
	})
})
