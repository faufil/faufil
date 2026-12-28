import { describe, expect, it } from 'vitest'

import { buildMultiAssetTrailBreadcrumbs, buildTrailBreadcrumbs } from './trail-breadcrumbs'

describe('buildTrailBreadcrumbs', () => {
	it('returns an empty line for 0 or 1 point', () => {
		expect(buildTrailBreadcrumbs([])).toEqual({
			lineGeoJSON: { type: 'FeatureCollection', features: [] },
		})

		const single = [{ lat: 48.8566, lon: 2.3522, computedAt: '2026-07-28T12:00:00Z' }]
		expect(buildTrailBreadcrumbs(single)).toEqual({
			lineGeoJSON: { type: 'FeatureCollection', features: [] },
		})
	})

	it('builds one 2-point segment per consecutive pair, reconstructing the full path in order', () => {
		const history = [
			{ lat: 48.85, lon: 2.35, computedAt: '2026-07-28T12:00:00Z' },
			{ lat: 48.851, lon: 2.35, computedAt: '2026-07-28T12:02:00Z' },
			{ lat: 48.852, lon: 2.35, computedAt: '2026-07-28T12:05:30Z' },
			{ lat: 48.854, lon: 2.35, computedAt: '2026-07-28T12:15:00Z' },
		]

		const { lineGeoJSON } = buildTrailBreadcrumbs(history)

		expect(lineGeoJSON.features).toHaveLength(3)
		expect(lineGeoJSON.features.map((f) => f.geometry.coordinates)).toEqual([
			[
				[2.35, 48.85],
				[2.35, 48.851],
			],
			[
				[2.35, 48.851],
				[2.35, 48.852],
			],
			[
				[2.35, 48.852],
				[2.35, 48.854],
			],
		])
	})

	it('fades opacity from oldest (most transparent) to newest (most opaque) segment', () => {
		const history = [
			{ lat: 48.85, lon: 2.35, computedAt: '2026-07-28T12:00:00Z' },
			{ lat: 48.851, lon: 2.35, computedAt: '2026-07-28T12:02:00Z' },
			{ lat: 48.852, lon: 2.35, computedAt: '2026-07-28T12:05:30Z' },
			{ lat: 48.854, lon: 2.35, computedAt: '2026-07-28T12:15:00Z' },
		]

		const { lineGeoJSON } = buildTrailBreadcrumbs(history)
		const opacities = lineGeoJSON.features.map((f) => f.properties.opacity as number)

		expect(opacities[0]).toBeCloseTo(0.15) // oldest edge — most transparent
		expect(opacities[opacities.length - 1]).toBeCloseTo(0.9) // newest edge — most opaque
		// Strictly increasing — a smooth fade, not a jump.
		for (let i = 1; i < opacities.length; i++) {
			expect(opacities[i]).toBeGreaterThan(opacities[i - 1] as number)
		}
	})

	it('renders a single-edge trail (2 points) fully opaque, nothing to fade against', () => {
		const history = [
			{ lat: 48.85, lon: 2.35, computedAt: '2026-07-28T12:00:00Z' },
			{ lat: 48.851, lon: 2.35, computedAt: '2026-07-28T12:02:00Z' },
		]

		const { lineGeoJSON } = buildTrailBreadcrumbs(history)
		expect(lineGeoJSON.features).toHaveLength(1)
		expect(lineGeoJSON.features[0]?.properties.opacity).toBeCloseTo(0.9)
	})
})

describe('buildMultiAssetTrailBreadcrumbs', () => {
	it('groups history by assetId and assigns colors from map to every segment', () => {
		const history = [
			{ assetId: 'asset-1', lat: 48.0, lon: 2.0, computedAt: '2026-07-28T12:00:00Z' },
			{ assetId: 'asset-1', lat: 48.05, lon: 2.05, computedAt: '2026-07-28T12:05:00Z' },
			{ assetId: 'asset-1', lat: 48.1, lon: 2.1, computedAt: '2026-07-28T12:10:00Z' },
			{ assetId: 'asset-2', lat: 49.0, lon: 3.0, computedAt: '2026-07-28T12:00:00Z' },
			{ assetId: 'asset-2', lat: 49.1, lon: 3.1, computedAt: '2026-07-28T12:10:00Z' },
		]
		const colors = new Map([
			['asset-1', '#3b82f6'],
			['asset-2', '#ef4444'],
		])

		const res = buildMultiAssetTrailBreadcrumbs(history, colors)
		// asset-1 has 3 points -> 2 segments, asset-2 has 2 points -> 1 segment.
		expect(res.lineGeoJSON.features).toHaveLength(3)
		const asset1Segments = res.lineGeoJSON.features.filter(
			(f) => f.properties.assetId === 'asset-1',
		)
		const asset2Segments = res.lineGeoJSON.features.filter(
			(f) => f.properties.assetId === 'asset-2',
		)
		expect(asset1Segments).toHaveLength(2)
		expect(asset2Segments).toHaveLength(1)
		expect(asset1Segments.every((f) => f.properties.color === '#3b82f6')).toBe(true)
		expect(asset2Segments.every((f) => f.properties.color === '#ef4444')).toBe(true)
	})
})
