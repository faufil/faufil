import { describe, expect, it } from 'vitest'

import { type BillboardInputs, billboardPlacements } from './billboard-placements'
import type { PoiRow } from './dialogs'
import type { AssetRow, LivePosition } from './operation-map-types'

const position = { assetId: 'a1', lat: 0, lon: 0, places: [] } as unknown as LivePosition
const asset = { id: 'a1', name: 'Moyen 4' } as AssetRow
const poi = { id: 'p1', name: 'Citerne de Sallières', lat: 0, lon: 0 } as PoiRow

function inputs(overrides: Partial<BillboardInputs> = {}): BillboardInputs {
	return {
		points: [{ ref: { kind: 'asset', id: 'a1' }, x: 200, y: 300 }],
		labelPlacements: new Map(),
		markerById: new Map([['a1', position]]),
		assetById: new Map([['a1', asset]]),
		poiPositionById: new Map([['p1', poi]]),
		markerName: (name) => name,
		showAssetLabels: true,
		hoveredAssetId: null,
		selectedAssetIds: new Set(),
		alarmedAssetIds: new Set(),
		...overrides,
	}
}

describe('billboardPlacements', () => {
	it('keeps a lone Moyen on the shortest stem', () => {
		expect(billboardPlacements(inputs()).get('a1')).toEqual({ step: 0, iconOnly: false })
	})

	it('raises the label above a POI name drawn where the label would stand', () => {
		const points = [
			{ ref: { kind: 'asset' as const, id: 'a1' }, x: 200, y: 300 },
			{ ref: { kind: 'poi' as const, id: 'p1' }, x: 230, y: 360 },
		]
		// The POI's name sits 98px above its badge, right where the label would stand.
		const labelPlacements = new Map([['poi:p1', { dx: 0, dy: -98, side: 'top' as const }]])
		const placement = billboardPlacements(inputs({ points, labelPlacements })).get('a1')
		expect(placement?.step).toBeGreaterThan(0)
	})

	it('shows only the icon when names are hidden, the name when selected', () => {
		const hidden = inputs({ showAssetLabels: false })
		expect(billboardPlacements(hidden).get('a1')?.iconOnly).toBe(true)
		const selected = inputs({ showAssetLabels: false, selectedAssetIds: new Set(['a1']) })
		expect(billboardPlacements(selected).get('a1')?.iconOnly).toBe(false)
	})
})
