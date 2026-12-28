import { describe, expect, it } from 'vitest'

import { MAP_STYLES, isMapStyleId } from './map-styles'

// Eight basemaps (was three).
describe('isMapStyleId', () => {
	it('accepts every curated id, including the five newer ones', () => {
		expect(isMapStyleId('streets')).toBe(true)
		expect(isMapStyleId('positron')).toBe(true)
		expect(isMapStyleId('dark')).toBe(true)
		expect(isMapStyleId('satellite')).toBe(true)
		expect(isMapStyleId('topo')).toBe(true)
		expect(isMapStyleId('ign-plan')).toBe(true)
		expect(isMapStyleId('ign-ortho')).toBe(true)
		expect(isMapStyleId('hot')).toBe(true)
	})

	it('rejects an unknown id', () => {
		expect(isMapStyleId('not-a-real-style')).toBe(false)
		expect(isMapStyleId(null)).toBe(false)
	})
})

describe('MAP_STYLES', () => {
	it('resolves a style for every curated id', () => {
		expect(Object.keys(MAP_STYLES).sort()).toEqual(
			['streets', 'positron', 'dark', 'satellite', 'topo', 'ign-plan', 'ign-ortho', 'hot'].sort(),
		)
		expect(MAP_STYLES['ign-plan']).toMatch(/\/map-styles\/ign-plan\.json$/)
	})

	it('gives every raster source its own maxzoom, so overzoom is explicit rather than a missing default', () => {
		for (const id of ['satellite', 'topo', 'ign-ortho', 'hot'] as const) {
			const style = MAP_STYLES[id]
			if (typeof style === 'string') throw new Error(`expected ${id} to be a raster style`)
			for (const source of Object.values(style.sources)) {
				if (source.type !== 'raster') continue
				expect(source.maxzoom).toBeDefined()
			}
		}
	})
})
