import { describe, expect, it } from 'vitest'

import { computeSpiderfyOffsets } from './asset-spiderfy'
import { type LonLatOf, locateMarker } from './marker-location'
import { markerRefKey } from './marker-ref-key'

const positions: Record<string, { lon: number; lat: number }> = {
	'asset:a1': { lon: 4.8, lat: 45.7 },
	'asset:a2': { lon: 4.802, lat: 45.702 },
	'poi:p1': { lon: 4.804, lat: 45.704 },
}
const lonLatOf: LonLatOf = (ref) => positions[markerRefKey(ref.kind, ref.id)]
const anchor = { x: 0, y: 0 }

describe('locateMarker', () => {
	it('a lone marker is at its own position, with no offset', () => {
		const clusters = [{ ids: ['asset:a1'], anchor, separationPx: 30 }]
		expect(locateMarker(clusters, 'asset:a1', lonLatOf)).toEqual({
			lon: 4.8,
			lat: 45.7,
			offset: [0, 0],
			grouped: false,
		})
	})

	it('a fanned marker sits at the pile centroid, shifted by its ring offset', () => {
		const clusters = [{ ids: ['asset:a1', 'asset:a2', 'poi:p1'], anchor, separationPx: 30 }]
		const location = locateMarker(clusters, 'asset:a2', lonLatOf)
		const ring = computeSpiderfyOffsets(3, 30)
		expect(location?.lon).toBeCloseTo(4.802)
		expect(location?.lat).toBeCloseTo(45.702)
		expect(location?.offset).toEqual([ring[1].dx, ring[1].dy])
		expect(location?.grouped).toBe(false)
	})

	it('a marker inside a counted point is at the point, flagged grouped', () => {
		const ids = Array.from({ length: 9 }, (_, index) => `asset:g${index}`)
		const groupLonLat: LonLatOf = (ref) => ({ lon: Number(ref.id.slice(1)), lat: 0 })
		const location = locateMarker([{ ids, anchor, separationPx: 30 }], 'asset:g3', groupLonLat)
		expect(location).toEqual({ lon: 4, lat: 0, offset: [0, 0], grouped: true })
	})

	it('a marker that is not on the map has no location', () => {
		const clusters = [{ ids: ['asset:a1'], anchor, separationPx: 30 }]
		expect(locateMarker(clusters, 'asset:missing', lonLatOf)).toBeNull()
	})
})
