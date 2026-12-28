import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { MARKER_SOURCE_ID } from '../lib/marker-feature'
import { GeoJSONSource } from './MapScreen.test-harness'

// Taps the combined marker source's own declarative `onPress`,
// the same way the native hit-test actually delivers a match: with the
// tapped feature's `properties` (`kind`/`poiId`) intact.
export async function tapPoiMarker(renderer: TestRenderer.ReactTestRenderer, poiId = 'poi-1') {
	const source = renderer.root
		.findAllByType(GeoJSONSource)
		.find((el) => el.props.id === MARKER_SOURCE_ID)
	if (!source) throw new Error('No marker source found')
	await act(() => {
		source.props.onPress({ nativeEvent: { features: [{ properties: { kind: 'poi', poiId } }] } })
	})
}
