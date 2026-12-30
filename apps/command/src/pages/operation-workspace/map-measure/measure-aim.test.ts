import { describe, expect, it } from 'vitest'

import type { PoiRow } from '../dialogs'
import type { AssetRow, LivePosition } from '../operation-map-types'
import { type AimCandidate, aimCandidates, aimedPoint, snapTarget } from './measure-aim'

// One degree is one pixel: the screen is the map.
const project = (c: AimCandidate) => ({ x: c.lon, y: c.lat })
const at = (id: string, x: number, y: number, kind: 'asset' | 'poi' = 'asset'): AimCandidate => ({
	kind,
	id,
	name: id,
	lat: y,
	lon: x,
})

describe('snapTarget', () => {
	it('takes the nearest Moyen or POI under 20 px of the viseur', () => {
		const near = at('laval', 110, 100)
		const nearer = at('local', 95, 104, 'poi')
		expect(snapTarget([near, nearer], project, { x: 100, y: 100 })).toBe(nearer)
	})

	it('takes nothing at 20 px or more', () => {
		expect(snapTarget([at('laval', 120, 100)], project, { x: 100, y: 100 })).toBeNull()
	})
})

describe('aimedPoint', () => {
	it('adds the Moyen snapped to, which takes the point with it when it moves', () => {
		expect(aimedPoint(at('laval', 0, 0), { lat: 44.7, lon: 5.4 })).toEqual({
			kind: 'asset',
			id: 'laval',
		})
	})

	it('adds the place under the viseur otherwise', () => {
		expect(aimedPoint(null, { lat: 44.7, lon: 5.4 })).toEqual({ kind: 'map', lat: 44.7, lon: 5.4 })
	})
})

describe('aimCandidates', () => {
	const assets = [
		{ id: 'a', name: 'Binôme Laval' },
		{ id: 'b', name: '4x4 Die' },
		{ id: 'c', name: 'Sans position' },
	] as AssetRow[]
	const positions = {
		a: { assetId: 'a', lat: 44.7, lon: 5.4 },
		b: { assetId: 'b', lat: 44.75, lon: 5.37 },
	} as unknown as Record<string, LivePosition>
	const pois = [
		{ id: 'p', name: 'Local', lat: 44.76, lon: 5.36 },
		{ id: 'q', name: 'À placer', lat: null, lon: null },
	] as PoiRow[]

	it('keeps the Moyens shown on the map and the POI placed on it', () => {
		const ids = aimCandidates(positions, assets, pois, new Set(['b'])).map((c) => c.id)
		expect(ids).toEqual(['a', 'p'])
	})
})
