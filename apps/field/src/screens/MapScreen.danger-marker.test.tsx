import type TestRenderer from 'react-test-renderer'

import {
	MARKER_DANGER_BADGE_LAYER_ID,
	MARKER_DANGER_ICON_LAYER_ID,
} from '../lib/danger-marker-layers'
import { MARKER_SOURCE_ID } from '../lib/marker-feature'
import {
	GeoJSONSource,
	Layer,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

describe('MapScreen dangerous POI marker', () => {
	const markerSource = (renderer: TestRenderer.ReactTestRenderer) =>
		renderer.root.findAllByType(GeoJSONSource).find((el) => el.props.id === MARKER_SOURCE_ID)
	const markerLayer = (renderer: TestRenderer.ReactTestRenderer, id: string) =>
		renderer.root.findAllByType(Layer).find((el) => el.props.id === id)

	// The danger sign is a shape (a triangle on a white disc), so it reads on any
	// basemap and without relying on color.
	it('marks a dangerous POI with a danger sign, gated in the filter', async () => {
		mockData.pois = mockData.pois.map((poi) => ({ ...poi, dangerous: true }))
		const { renderer } = await renderMapScreen(readingFixture())

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		expect(features.find((f) => f.properties?.kind === 'poi')?.properties?.dangerous).toBe(true)
		const dangerFilter = ['all', ['!', ['has', 'point_count']], ['==', ['get', 'dangerous'], true]]
		expect(markerLayer(renderer, MARKER_DANGER_BADGE_LAYER_ID)?.props.filter).toEqual(dangerFilter)
		const icon = markerLayer(renderer, MARKER_DANGER_ICON_LAYER_ID)
		expect(icon?.props.filter).toEqual(dangerFilter)
		expect(icon?.props.layout['icon-image']).toBe('poi-alert-triangle')
	})
})
