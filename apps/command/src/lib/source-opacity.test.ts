import { describe, expect, it } from 'vitest'

import { cleanSourceOpacity, loadSourceOpacity, persistSourceOpacity } from './source-opacity'

function memoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => void store.set(key, value),
	}
}

describe('source opacity', () => {
	it('is empty until something is stored, and ignores the old checked-layers key', () => {
		const storage = memoryStorage()
		storage.setItem(
			'faufil-map-layers-u1-op',
			JSON.stringify({ activeLayerIds: ['a'], opacityById: { a: 40 } }),
		)
		expect(loadSourceOpacity(storage, 'u1', 'op')).toEqual({})
	})

	it('persists per user and Operation', () => {
		const storage = memoryStorage()
		persistSourceOpacity(storage, 'u1', 'op', { a: 40 })
		expect(loadSourceOpacity(storage, 'u1', 'op')).toEqual({ a: 40 })
		expect(loadSourceOpacity(storage, 'u2', 'op')).toEqual({})
		expect(loadSourceOpacity(storage, 'u1', 'other')).toEqual({})
	})

	it('falls back to empty on a corrupted value', () => {
		const storage = memoryStorage()
		storage.setItem('faufil-source-opacity-u1-op', 'not json')
		expect(loadSourceOpacity(storage, 'u1', 'op')).toEqual({})
	})

	it('drops unknown Sources, keeping the reference when nothing changed', () => {
		const opacity = { a: 40, gone: 20 }
		expect(cleanSourceOpacity(opacity, new Set(['a']))).toEqual({ a: 40 })
		expect(cleanSourceOpacity(opacity, new Set(['a', 'gone']))).toBe(opacity)
	})
})
