// Imported first so its MapLibre mock registers before anything loads the module.
import {
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreenIn,
	zoneFixture,
	zoneTypeFixture,
} from './MapScreen.test-harness'

import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { lightOnlyColors, paintsDarkSurface } from '../theme/dark-render.test-harness'

// The map screen in the dark theme: its top bar, the controls over the map, the
// destination card, the search and the « Affichage de la carte » sheet.
const misses = (renderer: TestRenderer.ReactTestRenderer) => lightOnlyColors(renderer.root)

async function press(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	await act(() => {
		renderer.root.findAll((node) => node.props.testID === testID)[0].props.onPress()
	})
}

describe('MapScreen in the dark theme', () => {
	beforeEach(() => {
		mockData.destination = destinationFixture()
		mockData.zones = [zoneFixture()]
		mockData.zoneTypes = [zoneTypeFixture()]
	})

	it('leaves no light color on the screen and its destination card', async () => {
		const { renderer } = await renderMapScreenIn('dark', readingFixture())
		expect(misses(renderer)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('leaves no light color in the search', async () => {
		const { renderer } = await renderMapScreenIn('dark', readingFixture())
		await press(renderer, 'map-search-fab')
		expect(misses(renderer)).toEqual([])
	})

	it('leaves no light color in « Affichage de la carte »', async () => {
		const { renderer } = await renderMapScreenIn('dark', readingFixture())
		await press(renderer, 'map-settings-trigger')
		expect(misses(renderer)).toEqual([])
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})
})
