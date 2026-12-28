import type { ReplayMapState } from '@/lib/replay-track'
import { describe, expect, it } from 'vitest'

import { buildReplayTrailGeoJSON } from './replay-trail-geojson'

describe('buildReplayTrailGeoJSON', () => {
	it('draws one coloured line per Moyen with at least two points', () => {
		const snapshot: ReplayMapState = {
			positions: [],
			crew: [],
			trails: [
				{
					assetId: 'a1',
					coordinates: [
						[2, 48],
						[2.1, 48.1],
					],
				},
				{ assetId: 'a2', coordinates: [[1, 45]] },
			],
		}
		const geojson = buildReplayTrailGeoJSON(snapshot, new Map([['a1', '#123456']]))
		expect(geojson.features).toHaveLength(1)
		expect(geojson.features[0]).toMatchObject({
			geometry: {
				type: 'LineString',
				coordinates: [
					[2, 48],
					[2.1, 48.1],
				],
			},
			properties: { assetId: 'a1', color: '#123456' },
		})
	})
})
