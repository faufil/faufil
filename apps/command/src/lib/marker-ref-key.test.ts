import { describe, expect, it } from 'vitest'

import { markerRefKey, parseMarkerRefKey } from './marker-ref-key'

describe('markerRefKey / parseMarkerRefKey', () => {
	it('round-trips each marker kind', () => {
		for (const kind of ['asset', 'poi'] as const) {
			expect(parseMarkerRefKey(markerRefKey(kind, 'abc-123'))).toEqual({ kind, id: 'abc-123' })
		}
	})

	it('keeps an id that itself contains a colon intact', () => {
		// the separator is the *first* colon — parseMarkerRefKey must not split on a
		// later one that happens to be part of the id itself.
		expect(parseMarkerRefKey(markerRefKey('asset', 'a:b:c'))).toEqual({
			kind: 'asset',
			id: 'a:b:c',
		})
	})
})
