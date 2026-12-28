import type { ReplayMapState } from '@/lib/replay-track'
import { describe, expect, it } from 'vitest'

import { buildReplayCrewByAssetId, buildReplayPositions } from './replay-map-state'

function replay(overrides: Partial<ReplayMapState> = {}): ReplayMapState {
	return { positions: [], crew: [], trails: [], ...overrides }
}

describe('buildReplayPositions', () => {
	it('returns an empty record when there is no replay snapshot', () => {
		expect(buildReplayPositions(null, 'op1')).toEqual({})
		expect(buildReplayPositions(undefined, 'op1')).toEqual({})
	})

	it('adapts each replay position into a LivePosition keyed by assetId', () => {
		const at = Date.parse('2026-01-01T00:00:00Z')
		const snapshot = replay({ positions: [{ assetId: 'a1', lat: 1, lon: 2, heading: 90, at }] })
		const result = buildReplayPositions(snapshot, 'op1')
		expect(result.a1).toEqual({
			assetId: 'a1',
			operationId: 'op1',
			lat: 1,
			lon: 2,
			accuracy: null,
			heading: 90,
			speed: null,
			lastCapturedAt: '2026-01-01T00:00:00.000Z',
			createdAt: '2026-01-01T00:00:00.000Z',
			updatedAt: '2026-01-01T00:00:00.000Z',
			places: [],
		})
	})
})

describe('buildReplayCrewByAssetId', () => {
	it('returns an empty record when there is no replay snapshot', () => {
		expect(buildReplayCrewByAssetId(null)).toEqual({})
	})

	it('groups crew members per Moyen', () => {
		const snapshot = replay({
			crew: [
				{ assetId: 'a1', userId: 'u1', userName: 'Alice' },
				{ assetId: 'a1', userId: 'u2', userName: 'Bob' },
				{ assetId: 'a2', userId: 'u3', userName: 'Carol' },
			],
		})
		expect(buildReplayCrewByAssetId(snapshot)).toEqual({
			a1: [
				{ userId: 'u1', userName: 'Alice' },
				{ userId: 'u2', userName: 'Bob' },
			],
			a2: [{ userId: 'u3', userName: 'Carol' }],
		})
	})
})
