import { afterEach, describe, expect, it, vi } from 'vitest'

import { summarizeFile, summarizeUrl } from './layer-import-api'

const SUMMARY = {
	format: 'geojson',
	featureCount: 3,
	byGeometry: { point: 3, line: 0, polygon: 0 },
	validCount: 3,
	invalidCount: 0,
	attributes: ['name'],
	crs: { name: 'WGS 84', epsg: 4326 },
	extent: [2.34, 48.85, 2.36, 48.86],
	inPerimeterCount: null,
	layerNames: ['points'],
	asLinkedLayer: false,
}

// The shape apps/api really answers with (`{ stageId, summary }`), not the flat one the
// wizard uses.
function stubSummaryRoute() {
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => Response.json({ stageId: 'stage-1', summary: SUMMARY })),
	)
}

describe('layer import summary', () => {
	afterEach(() => vi.unstubAllGlobals())

	it('flattens the answer for a file', async () => {
		stubSummaryRoute()
		const stage = await summarizeFile('operation-1', new File(['{}'], 'points.geojson'))
		expect(stage).toEqual({ ...SUMMARY, stageId: 'stage-1' })
	})

	it('flattens the answer for an address', async () => {
		stubSummaryRoute()
		const stage = await summarizeUrl('operation-1', {
			url: 'https://example.org/points.geojson',
			format: 'geojson',
		})
		expect(stage).toEqual({ ...SUMMARY, stageId: 'stage-1' })
	})
})
