import { describe, expect, it } from 'vitest'

import { buildReplayTrackColumns } from './replay-track'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'

function row(assetId: string, ms: number, lat: number, lon: number, heading: number | null = null) {
	return { assetId, capturedAt: new Date(ms), lat, lon, heading }
}

describe('buildReplayTrackColumns', () => {
	it('splits rows into one ascending column set per Moyen', () => {
		const tracks = buildReplayTrackColumns([
			row(A, 1000, 48.1, 2.1),
			row(B, 1500, 45.0, 1.0, 90),
			row(A, 2000, 48.2, 2.2),
		])
		expect(tracks).toEqual([
			{ assetId: A, t: [1000, 2000], lat: [48.1, 48.2], lon: [2.1, 2.2], heading: [null, null] },
			{ assetId: B, t: [1500], lat: [45], lon: [1], heading: [90] },
		])
	})

	it('drops only a row identical to the previous one of the same Moyen', () => {
		const tracks = buildReplayTrackColumns([
			row(A, 1000, 48.1, 2.1, 10),
			row(A, 2000, 48.1, 2.1, 10), // identical: dropped
			row(A, 3000, 48.1, 2.1, 20), // heading changed: kept
			row(A, 4000, 48.2, 2.1, 20), // moved: kept
			row(A, 5000, 48.1, 2.1, 10), // back to an earlier value, not the previous one: kept
		])
		expect(tracks[0]?.t).toEqual([1000, 3000, 4000, 5000])
	})

	it('rounds coordinates to 1e-6 degree', () => {
		const tracks = buildReplayTrackColumns([row(A, 1000, 48.12345678, 2.98765432)])
		expect(tracks[0]?.lat).toEqual([48.123457])
		expect(tracks[0]?.lon).toEqual([2.987654])
	})
})
