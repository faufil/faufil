import { describe, expect, it } from 'vitest'

import { buildCheckedSnapshot } from './checked-snapshot'
import type { CatalogSourceEntry } from './convert-types'
import { buildSnapshotEntry } from './snapshot'
import {
	type WmsCheckIo,
	layersAcceptWebMercator,
	sampleTileBbox,
	verifyWmsProjections,
	wmsCapabilitiesUrl,
} from './wms-capabilities'

// Trimmed from the GEBCO capabilities (WMS 1.3.0, MapServer): the projections
// sit on the root layer only, the requested layer inherits them.
const INHERITED_CAPABILITIES = `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms">
  <Service><Name>WMS</Name><Title>GEBCO</Title></Service>
  <Capability>
    <Layer>
      <Name>GEBCO_Grid</Name>
      <CRS>EPSG:4326</CRS>
      <CRS>EPSG:3857</CRS>
      <EX_GeographicBoundingBox><westBoundLongitude>-180</westBoundLongitude></EX_GeographicBoundingBox>
      <BoundingBox CRS="EPSG:3857" minx="-2e7" miny="-2e7" maxx="2e7" maxy="2e7"/>
      <Layer queryable="0">
        <Name>GEBCO_LATEST</Name>
        <Title>Shaded relief</Title>
        <Style><Name>default</Name><Title>default</Title></Style>
      </Layer>
      <Layer queryable="0"><Name>GEBCO_LATEST_2</Name><Title>Colour</Title></Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>`

// Trimmed from a NOAA ArcGIS WMSServer: geographic projections only.
const NO_WEB_MERCATOR_CAPABILITIES = `<?xml version="1.0" encoding="UTF-8"?>
<!-- generated -->
<WMS_Capabilities version="1.3.0">
  <Capability>
    <Layer>
      <Title>NHC</Title>
      <CRS>CRS:84</CRS>
      <CRS>EPSG:4326</CRS>
      <Layer><Name>396</Name><Title>7-Day areas</Title><CRS>EPSG:4269</CRS></Layer>
      <Layer><Name>398</Name><Title>EPSG:3857 mentioned in a title only</Title></Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>`

// WMS 1.1.1 with a namespace prefix and space-separated SRS codes.
const SRS_CAPABILITIES = `<?xml version="1.0"?>
<!DOCTYPE WMT_MS_Capabilities SYSTEM "http://schemas.opengis.net/wms/1.1.1/WMS_MS_Capabilities.dtd">
<wms:WMT_MS_Capabilities version="1.1.1">
  <wms:Capability>
    <wms:Layer>
      <wms:SRS>EPSG:4326 EPSG:3857</wms:SRS>
      <wms:Layer><wms:Name>ir108</wms:Name></wms:Layer>
    </wms:Layer>
  </wms:Capability>
</wms:WMT_MS_Capabilities>`

function wmsEntry(
	id: string,
	url: string,
	overrides: Partial<CatalogSourceEntry> = {},
): CatalogSourceEntry {
	return {
		id,
		name: id,
		type: 'wms',
		category: 'relief',
		url,
		crs: 'EPSG:4326',
		bbox: [-180, -85, 180, 85],
		license: 'CC-BY-4.0',
		attribution: 'GEBCO',
		...overrides,
	}
}

const GEBCO = wmsEntry(
	'global-gebco-shaded-relief',
	'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&LAYERS=GEBCO_LATEST&STYLES=default&FORMAT=image/png',
)
const NHC = wmsEntry(
	'global-nhc-outlook-7day-areas',
	'https://mapservices.weather.noaa.gov/tropical/MapServer/WMSServer?SERVICE=WMS&VERSION=1.3.0&LAYERS=396&FORMAT=image/png',
)
const USGS = wmsEntry(
	'global-fews-chirps-rainfall-month',
	'https://dmsdata.cr.usgs.gov/geoserver/wms?SERVICE=WMS&VERSION=1.3.0&LAYERS=chirps&FORMAT=image/png',
)

function fakeIo(
	documents: Record<string, string>,
	tileIsImage = true,
): WmsCheckIo & { asked: string[] } {
	const asked: string[] = []
	return {
		asked,
		async fetchText(url) {
			asked.push(url)
			const host = new URL(url).host
			const document = documents[host]
			if (document === undefined) throw new Error('timeout')
			return document
		},
		async fetchIsImage() {
			return tileIsImage
		},
	}
}

describe('layersAcceptWebMercator', () => {
	it('accepts a projection inherited from a parent layer', () => {
		expect(layersAcceptWebMercator(INHERITED_CAPABILITIES, ['GEBCO_LATEST'])).toBe(true)
	})

	it('refuses a layer without EPSG:3857, whatever its title says', () => {
		expect(layersAcceptWebMercator(NO_WEB_MERCATOR_CAPABILITIES, ['396'])).toBe(false)
		expect(layersAcceptWebMercator(NO_WEB_MERCATOR_CAPABILITIES, ['398'])).toBe(false)
	})

	it('refuses a layer the service does not list (a style name does not count)', () => {
		expect(layersAcceptWebMercator(INHERITED_CAPABILITIES, ['default'])).toBe(false)
	})

	it('reads WMS 1.1.1 SRS lists behind a namespace prefix', () => {
		expect(layersAcceptWebMercator(SRS_CAPABILITIES, ['ir108'])).toBe(true)
	})
})

describe('wmsCapabilitiesUrl', () => {
	it('keeps the version and a MapServer map= parameter', () => {
		expect(
			wmsCapabilitiesUrl(
				'https://example.org/cgi-bin/mapserv?map=/srv/relief.map&SERVICE=WMS&VERSION=1.1.1&LAYERS=a',
			),
		).toBe(
			'https://example.org/cgi-bin/mapserv?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.1.1&map=/srv/relief.map',
		)
	})
})

describe('sampleTileBbox', () => {
	it('gives the Web Mercator box of a zoom 4 tile around the center', () => {
		const [minX, minY, maxX, maxY] = sampleTileBbox([0, 40, 10, 50]).split(',').map(Number)
		expect(maxX - minX).toBeCloseTo(2_504_688.54, 1)
		expect(maxY - minY).toBeCloseTo(2_504_688.54, 1)
		expect(minX).toBeLessThanOrEqual(556_597)
		expect(maxX).toBeGreaterThan(556_597)
	})
})

describe('verifyWmsProjections', () => {
	it('announces a service accepting EPSG:3857 in it, which then converts', async () => {
		const result = await verifyWmsProjections([GEBCO], {
			io: fakeIo({ 'wms.gebco.net': INHERITED_CAPABILITIES }),
			previous: [],
		})
		expect(result.rejected).toEqual({})
		expect(result.catalog[0]?.crs).toBe('EPSG:3857')
		const converted = buildSnapshotEntry(result.catalog[0] as CatalogSourceEntry)
		expect(converted.ok && converted.entry.kind).toBe('raster-tiles')
	})

	it('rejects a service without EPSG:3857 as wms-no-3857', async () => {
		const result = await verifyWmsProjections([NHC], {
			io: fakeIo({ 'mapservices.weather.noaa.gov': NO_WEB_MERCATOR_CAPABILITIES }),
			previous: [],
		})
		expect(result.rejected).toEqual({ [NHC.id]: 'wms-no-3857' })
		expect(result.catalog).toEqual([])
	})

	it('rejects a service whose sample tile is not an image as wms-tile-failed', async () => {
		const result = await verifyWmsProjections([GEBCO], {
			io: fakeIo({ 'wms.gebco.net': INHERITED_CAPABILITIES }, false),
			previous: [],
		})
		expect(result.rejected).toEqual({ [GEBCO.id]: 'wms-tile-failed' })
	})

	it('keeps a service that does not answer when the previous snapshot had it', async () => {
		const previousEntry = buildSnapshotEntry({ ...USGS, crs: 'EPSG:3857' })
		if (!previousEntry.ok) throw new Error('fixture does not convert')
		const unknown = wmsEntry('global-fews-ndvi-anomaly-asia', USGS.url.replace('chirps', 'ndvi'))

		const result = await verifyWmsProjections([USGS, unknown], {
			io: fakeIo({}),
			previous: [previousEntry.entry],
		})
		expect(result.kept).toEqual([previousEntry.entry])
		expect(result.rejected).toEqual({ [unknown.id]: 'wms-unreachable' })

		const { snapshot, summary } = buildCheckedSnapshot(result, {
			generatedAt: '2026-12-24',
			source: 'test',
		})
		expect(snapshot.entries.map((entry) => entry.id)).toEqual([USGS.id])
		expect(summary).toEqual({ read: 2, converted: 1, kept: 1, rejected: { 'wms-unreachable': 1 } })
	})

	it('reads each service once, and only for entries that would convert', async () => {
		const io = fakeIo({ 'wms.gebco.net': INHERITED_CAPABILITIES })
		const second = wmsEntry(
			'global-gebco-colour',
			GEBCO.url.replace('GEBCO_LATEST', 'GEBCO_LATEST_2'),
		)
		const dated = wmsEntry('global-gebco-dated', `${GEBCO.url}&TIME={time}`)
		const grid = wmsEntry('global-gebco-grid', GEBCO.url.replace('image/png', 'image/geotiff'))
		const native = wmsEntry('global-gebco-native', GEBCO.url, { crs: 'EPSG:3857' })

		const result = await verifyWmsProjections([GEBCO, second, dated, grid, native], {
			io,
			previous: [],
		})
		expect(io.asked).toHaveLength(1)
		expect(result.catalog.map((entry) => [entry.id, entry.crs])).toEqual([
			[GEBCO.id, 'EPSG:3857'],
			[second.id, 'EPSG:3857'],
			[dated.id, 'EPSG:4326'],
			[grid.id, 'EPSG:4326'],
			[native.id, 'EPSG:3857'],
		])
	})

	it('asks nothing offline and keeps the previous entries', async () => {
		const previousEntry = buildSnapshotEntry({ ...GEBCO, crs: 'EPSG:3857' })
		if (!previousEntry.ok) throw new Error('fixture does not convert')
		const io = fakeIo({ 'wms.gebco.net': INHERITED_CAPABILITIES })

		const result = await verifyWmsProjections([GEBCO, NHC], {
			io,
			previous: [previousEntry.entry],
			offline: true,
		})
		expect(io.asked).toEqual([])
		expect(result.kept).toEqual([previousEntry.entry])
		expect(result.rejected).toEqual({ [NHC.id]: 'wms-offline' })
	})
})
