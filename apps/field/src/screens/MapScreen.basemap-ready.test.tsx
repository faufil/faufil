// Imported first so its MapLibre mock registers before anything loads the module.
import { mockedStorage, readingFixture, renderMapScreenIn } from './MapScreen.test-harness'

import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { BasemapMap } from './MapScreen.Basemap'

// A basemap switch while the map loads its first one lost every layer on Android.
// The map waits for the basemap chosen on this device before it mounts, so it loads only
// that one.
const STYLE_KEY = 'faufil-field-map-style'

function mapNodes(renderer: TestRenderer.ReactTestRenderer) {
	// The gate itself carries the map's props: only what it renders counts.
	return renderer.root.findAll(
		(node) => node.props.testID === 'map-libre-map' && node.type !== BasemapMap,
	)
}

describe('MapScreen, the map waits for the chosen basemap', () => {
	const realGetItem = mockedStorage.getItem.getMockImplementation()
	afterEach(() => {
		mockedStorage.getItem.mockImplementation(realGetItem)
	})

	it('does not mount the map before the stored basemap is read', async () => {
		let resolveStored!: (value: string | null) => void
		mockedStorage.getItem.mockImplementation((key: string) =>
			key === STYLE_KEY
				? new Promise<string | null>((resolve) => {
						resolveStored = resolve
					})
				: realGetItem?.(key),
		)

		const { renderer } = await renderMapScreenIn('dark', readingFixture())
		expect(mapNodes(renderer)).toHaveLength(0)

		await act(async () => resolveStored('ign-plan'))
		const [map] = mapNodes(renderer)
		expect(map.props.mapStyle).toBe('https://api.faufil.app/map-styles/ign-plan.json')
	})

	it('mounts the map with the default basemap when none was chosen', async () => {
		const { renderer } = await renderMapScreenIn('dark', readingFixture())
		expect(mapNodes(renderer).length).toBeGreaterThan(0)
	})
})
