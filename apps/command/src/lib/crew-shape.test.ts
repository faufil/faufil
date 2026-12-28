import { describe, expect, it } from 'vitest'

import { buildCrewShapesGeoJSON, crewPlacesBounds, crewShapeOutline } from './crew-shape'

// Small offsets around a mountain village, in degrees.
const at = (dLat: number, dLon: number) => ({ lat: 44.75 + dLat, lon: 5.37 + dLon })

describe('crewShapeOutline', () => {
	it('joins two people with a line', () => {
		const outline = crewShapeOutline([at(0, 0), at(0.01, 0)])
		expect(outline?.kind).toBe('line')
		expect(outline?.coordinates).toHaveLength(2)
	})

	it('joins three people in a row with a line between the two ends', () => {
		const outline = crewShapeOutline([at(0, 0), at(0.005, 0.005), at(0.01, 0.01)])
		expect(outline).toEqual({
			kind: 'line',
			coordinates: [
				[5.37, 44.75],
				[5.38, 44.76],
			],
		})
	})

	it('keeps three vertices for four people, one in the middle', () => {
		const outline = crewShapeOutline([at(0, 0), at(0, 0.02), at(0.02, 0.01), at(0.007, 0.01)])
		expect(outline?.kind).toBe('polygon')
		// Closed ring: three vertices and the first one again.
		expect(outline?.coordinates).toHaveLength(4)
		expect(outline?.coordinates).not.toContainEqual([5.38, 44.757])
	})

	it('draws nothing when everyone stands on the same point', () => {
		expect(crewShapeOutline([at(0, 0), at(0, 0)])).toBeNull()
		expect(crewShapeOutline([at(0, 0)])).toBeNull()
	})
})

describe('buildCrewShapesGeoJSON', () => {
	it('carries the Moyen, its color and its fading on each shape', () => {
		const collection = buildCrewShapesGeoJSON([
			{ assetId: 'a', places: [at(0, 0), at(0.01, 0)], color: '#7c3aed', faded: true },
			{ assetId: 'b', places: [at(0, 0)], color: '#000', faded: false },
		])
		expect(collection.features).toHaveLength(1)
		expect(collection.features[0]?.properties).toEqual({
			assetId: 'a',
			color: '#7c3aed',
			faded: true,
		})
		expect(collection.features[0]?.geometry.type).toBe('LineString')
	})
})

describe('crewPlacesBounds', () => {
	it('frames every place', () => {
		expect(crewPlacesBounds([at(0, 0.01), at(0.02, 0)])).toEqual([
			[5.37, 44.75],
			[5.38, 44.77],
		])
		expect(crewPlacesBounds([])).toBeNull()
	})
})
