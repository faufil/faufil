import { describe, expect, it } from 'vitest'

import {
	loadTerrainEnabled,
	loadTerrainExaggeration,
	persistTerrainEnabled,
	persistTerrainExaggeration,
} from './map-terrain-preferences'

describe('terrain preferences', () => {
	it('starts in 2D at ×1', () => {
		const storage = new Map<string, string>()
		const getItem = (key: string) => storage.get(key) ?? null
		expect(loadTerrainEnabled({ getItem })).toBe(false)
		expect(loadTerrainExaggeration({ getItem })).toBe(1)
	})

	it('reads back the box and the exaggeration, ignoring an unknown factor', () => {
		const storage = new Map<string, string>()
		const getItem = (key: string) => storage.get(key) ?? null
		const setItem = (key: string, value: string) => storage.set(key, value)
		persistTerrainEnabled({ setItem }, true)
		persistTerrainExaggeration({ setItem }, 2.5)
		expect(loadTerrainEnabled({ getItem })).toBe(true)
		expect(loadTerrainExaggeration({ getItem })).toBe(2.5)
		storage.set('faufil-map-terrain-exaggeration', '7')
		expect(loadTerrainExaggeration({ getItem })).toBe(1)
	})
})
