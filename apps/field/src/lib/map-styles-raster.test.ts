import { buildMapStyles } from './map-styles'

// Without `glyphs`, every label request fails, and on the raster IGN Plan
// (vector now) the markers and Zones disappeared along with their labels.
describe('raster basemaps', () => {
	it('declares glyphs on every raster style, so the app labels can load', () => {
		const styles = buildMapStyles({
			streetsStyleUrl: 'https://example.test/streets-style.json',
			apiUrl: 'https://api.example.test',
		})
		for (const id of ['satellite', 'topo', 'ign-ortho', 'hot'] as const) {
			const style = styles[id]
			if (typeof style === 'string') throw new Error(`expected ${id} to be a raster style`)
			expect(style.glyphs).toMatch(/\{fontstack\}.*\{range\}/)
		}
	})
})
