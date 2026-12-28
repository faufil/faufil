import { describe, expect, it } from 'vitest'
import { RASTER_BASEMAP_SOURCES, type RasterBasemapId, buildRasterStyle } from './raster-basemaps'

const IDS: RasterBasemapId[] = ['satellite', 'topo', 'ign-ortho', 'hot']

describe('buildRasterStyle', () => {
	it.each(IDS)('%s exposes its raster source and a layer that reads it', (id) => {
		const style = buildRasterStyle(id)
		const { sourceId } = RASTER_BASEMAP_SOURCES[id]
		expect(style.version).toBe(8)
		expect(Object.keys(style.sources)).toEqual([sourceId])
		const source = style.sources[sourceId]
		expect(source?.type).toBe('raster')
		expect(source?.tiles.length).toBeGreaterThan(0)
		expect(source?.attribution).toBeTruthy()
		expect(source).not.toHaveProperty('sourceId')
		expect(style.layers).toEqual([{ id: sourceId, type: 'raster', source: sourceId }])
	})

	it('adds glyphs only when asked', () => {
		expect(buildRasterStyle('hot')).not.toHaveProperty('glyphs')
		expect(buildRasterStyle('hot', { glyphs: 'g/{fontstack}/{range}' }).glyphs).toBe(
			'g/{fontstack}/{range}',
		)
	})

	it('fills the IGN WMTS template with the layer and format', () => {
		const [ortho] = RASTER_BASEMAP_SOURCES['ign-ortho'].tiles
		expect(ortho).toContain('LAYER=HR.ORTHOIMAGERY.ORTHOPHOTOS')
		expect(ortho).toContain('FORMAT=image/jpeg')
		expect(ortho).toContain('TILEMATRIX={z}&TILEROW={y}&TILECOL={x}')
	})

	// « Plan IGN » is vector, served by the API: no raster source left.
	it('has no raster « Plan IGN »', () => {
		expect(Object.keys(RASTER_BASEMAP_SOURCES)).not.toContain('ign-plan')
	})
})
