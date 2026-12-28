import { describe, expect, it } from 'vitest'

import { journalMapTarget } from './journal-map-target'

const onMap = {
	assetIds: new Set(['a1']),
	poiIds: new Set(['p1']),
	zoneIds: new Set(['z1']),
}

describe('journalMapTarget', () => {
	it('offers a Moyen that has a position', () => {
		expect(journalMapTarget({ targetType: 'asset', targetId: 'a1' }, onMap)).toEqual({
			kind: 'asset',
			id: 'a1',
		})
	})

	it('offers a POI and a Zone still on the map', () => {
		expect(journalMapTarget({ targetType: 'poi', targetId: 'p1' }, onMap)).toEqual({
			kind: 'poi',
			id: 'p1',
		})
		expect(journalMapTarget({ targetType: 'zone', targetId: 'z1' }, onMap)).toEqual({
			kind: 'zone',
			id: 'z1',
		})
	})

	it('offers nothing for a target gone from the map or without a position', () => {
		expect(journalMapTarget({ targetType: 'asset', targetId: 'a2' }, onMap)).toBeNull()
		expect(journalMapTarget({ targetType: 'poi', targetId: 'p2' }, onMap)).toBeNull()
		expect(journalMapTarget({ targetType: 'zone', targetId: 'z2' }, onMap)).toBeNull()
	})

	it('offers nothing for an entry without a target or with another kind of target', () => {
		expect(journalMapTarget({ targetType: null, targetId: null }, onMap)).toBeNull()
		expect(journalMapTarget({ targetType: 'message', targetId: 'a1' }, onMap)).toBeNull()
		expect(journalMapTarget({ targetType: 'asset', targetId: null }, onMap)).toBeNull()
	})
})
