import { buildMapStyles, isMapStyleId } from './map-styles'

const SOURCES = {
	streetsStyleUrl: 'https://example.test/streets-style.json',
	apiUrl: 'https://api.example.test',
}

// Eight basemaps (was three): streets, positron, dark, satellite, topo,
// ign-plan, ign-ortho, hot.
describe('isMapStyleId', () => {
	it('accepts every curated id, including the five added later', () => {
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

describe('buildMapStyles', () => {
	it('resolves a style for every curated id', () => {
		const styles = buildMapStyles(SOURCES)
		expect(Object.keys(styles).sort()).toEqual(
			['streets', 'positron', 'dark', 'satellite', 'topo', 'ign-plan', 'ign-ortho', 'hot'].sort(),
		)
	})

	it('gives every raster source its own maxzoom, so overzoom is explicit rather than a missing default', () => {
		const styles = buildMapStyles(SOURCES)
		for (const id of ['satellite', 'topo', 'ign-ortho', 'hot'] as const) {
			const style = styles[id]
			if (typeof style === 'string') throw new Error(`expected ${id} to be a raster style`)
			for (const source of Object.values(style.sources)) {
				if (source.type !== 'raster') continue
				expect(source.maxzoom).toBeDefined()
			}
		}
	})
})
