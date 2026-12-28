import { describe, expect, it } from 'vitest'

import { buildReplayGhostGeoJSON } from './replay-ghost-geojson'
import { toReplayData } from './replay-track'

describe('buildReplayGhostGeoJSON', () => {
	it('draws the whole line of each Moyen, paler than the travelled part', () => {
		const { tracks } = toReplayData({
			tracks: [
				{
					assetId: 'a1',
					t: [0, 1, 2],
					lat: [48, 48.1, 48.2],
					lon: [2, 2, 2],
					heading: [null, null, null],
				},
				{ assetId: 'a2', t: [0], lat: [45], lon: [1], heading: [null] },
			],
			assignments: [],
			truncated: false,
		})
		const geojson = buildReplayGhostGeoJSON(tracks, new Map([['a1', '#123456']]))
		expect(geojson.features).toHaveLength(1)
		expect(geojson.features[0]?.geometry.coordinates).toHaveLength(3)
		expect(geojson.features[0]?.properties).toMatchObject({ assetId: 'a1', color: '#123456' })
		expect(geojson.features[0]?.properties.opacity).toBeLessThan(0.5)
	})
})
