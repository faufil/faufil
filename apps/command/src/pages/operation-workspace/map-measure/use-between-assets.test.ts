import { describe, expect, it } from 'vitest'

import { labelledLinks } from './between-assets-layer'
import { betweenSummary } from './between-assets-model'
import { type BetweenSources, shownBetweenAssets } from './between-sources'

const now = Date.parse('2026-12-28T09:00:00Z')
const fresh = '2026-12-28T08:59:30Z'

function sources(overrides: Partial<BetweenSources> = {}): BetweenSources {
	const asset = (id: string, statusId: string | null) =>
		({ id, name: id, statusId, assetTypeId: 'foot' }) as BetweenSources['assets'][number]
	const position = (lat: number, lastCapturedAt = fresh) =>
		({ lat, lon: 5, lastCapturedAt }) as unknown as BetweenSources['positions'][string]
	return {
		assets: [asset('a', 'ok'), asset('b', 'hs'), asset('c', null), asset('d', 'ok')],
		positions: { a: position(45), b: position(45.1), c: position(45.2, '2026-12-28T08:40:00Z') },
		statuses: [
			{ id: 'ok', code: 'available' },
			{ id: 'hs', code: 'out_of_service' },
		] as BetweenSources['statuses'],
		assetTypes: [{ id: 'foot', profile: 'pedestrian' }] as BetweenSources['assetTypes'],
		filteredOutAssetIds: new Set(),
		...overrides,
	}
}

describe('shownBetweenAssets', () => {
	it('keeps the Moyens with a position, Hors service left out', () => {
		const shown = shownBetweenAssets(sources(), now)
		expect(shown.map((asset) => asset.id)).toEqual(['a', 'c'])
		expect(shown[0]?.profile).toBe('pedestrian')
	})

	it('flags a position that is no longer up to date', () => {
		const shown = shownBetweenAssets(sources(), now)
		expect(shown.map((asset) => asset.stale)).toEqual([false, true])
	})

	it('follows the Pilotage filters', () => {
		const shown = shownBetweenAssets(sources({ filteredOutAssetIds: new Set(['a']) }), now)
		expect(shown.map((asset) => asset.id)).toEqual(['c'])
	})
})

describe('labelledLinks', () => {
	it('labels a pair that is each other’s nearest once', () => {
		const assets = shownBetweenAssets(sources(), now)
		const { nearest } = betweenSummary('crow', assets, null)
		expect(labelledLinks({ nearest, hovered: null })).toHaveLength(1)
	})
})
