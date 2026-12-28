import { describe, expect, it } from 'vitest'

import { buildZoneFeatureCollection } from './zone-feature'

const zone = {
	id: 'zone-1',
	name: 'Zone rouge',
	zoneTypeId: 'zone-type-1',
	geometry: {
		type: 'Polygon' as const,
		coordinates: [
			[
				[4.8, 45.7],
				[4.9, 45.7],
				[4.9, 45.8],
				[4.8, 45.8],
				[4.8, 45.7],
			] as [number, number][],
		],
	},
}

const zoneType = {
	strokeColor: '#dc2626',
	strokeWidth: 3,
	strokeStyle: 'dashed' as const,
	fillColor: '#fecaca',
}

describe('buildZoneFeatureCollection', () => {
	it('returns one Feature per zone, carrying its geometry unchanged', () => {
		const result = buildZoneFeatureCollection([zone], new Map([[zone.zoneTypeId, zoneType]]))

		expect(result.features).toHaveLength(1)
		expect(result.features[0]?.geometry).toEqual(zone.geometry)
	})

	it("styles a feature from its own Zone Type's stroke/fill", () => {
		const result = buildZoneFeatureCollection([zone], new Map([[zone.zoneTypeId, zoneType]]))

		expect(result.features[0]?.properties).toEqual({
			zoneId: 'zone-1',
			name: 'Zone rouge',
			strokeColor: zoneType.strokeColor,
			strokeWidth: zoneType.strokeWidth,
			strokeStyle: zoneType.strokeStyle,
			fillColor: zoneType.fillColor,
		})
	})

	// The Zone's name rides in the feature properties, where the map's
	// symbol layer reads it as the on-map label (`text-field`).
	it("carries the Zone's name for the label layer", () => {
		const result = buildZoneFeatureCollection([zone], new Map([[zone.zoneTypeId, zoneType]]))

		expect(result.features[0]?.properties.name).toBe('Zone rouge')
	})

	// A Zone whose Type has since been deleted shouldn't crash the render —
	// falls back to a neutral, fully-opaque-nothing style instead.
	it('falls back to neutral styling when the Zone Type is missing', () => {
		const result = buildZoneFeatureCollection([zone], new Map())

		expect(result.features[0]?.properties).toEqual({
			zoneId: 'zone-1',
			name: 'Zone rouge',
			strokeColor: '#000000',
			strokeWidth: 2,
			strokeStyle: 'solid',
			fillColor: 'transparent',
		})
	})

	it('returns an empty FeatureCollection for no zones', () => {
		expect(buildZoneFeatureCollection([], new Map())).toEqual({
			type: 'FeatureCollection',
			features: [],
		})
	})
})
