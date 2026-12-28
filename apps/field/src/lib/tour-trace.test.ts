import type { TourLeg } from '@faufil/domain'

import { buildTourTraceGeoJSON } from './tour-trace'
import type { TourItem } from './tour-view'

const item = (key: string, state: TourItem['state']): TourItem => ({
	key,
	rank: 0,
	poiId: `p${key}`,
	name: key,
	state,
	stopId: state === 'current' || state === 'reached' ? null : key,
	dispatchId: null,
	tag: null,
	distanceMeters: null,
})
const points = new Map([
	['ph', { lat: 45, lon: 5 }],
	['pa', { lat: 45.01, lon: 5 }],
	['pb', { lat: 45.02, lon: 5 }],
])

const line = (from: number, to: number) => ({
	type: 'LineString' as const,
	coordinates: [
		[5, from],
		[5, to],
	] as [number, number][],
})

const leg = (key: string, status: TourLeg['status'], from: number, to: number): TourLeg => ({
	poiId: `p${key}`,
	status,
	geometry: status === 'ok' ? line(from, to) : null,
	distanceMeters: status === 'ok' ? 1000 : null,
	durationSeconds: status === 'ok' ? 600 : null,
	ascentMeters: null,
	steps: [],
})

const kinds = (collection: GeoJSON.FeatureCollection) =>
	collection.features.map((feature) => feature.properties?.kind)

describe('buildTourTraceGeoJSON', () => {
	const items = [item('h', 'current'), item('a', 'planned'), item('b', 'planned')]

	it('draws every planned leg by its path', () => {
		const trace = buildTourTraceGeoJSON({
			items,
			points,
			legs: [leg('a', 'ok', 45, 45.01), leg('b', 'ok', 45.01, 45.02)],
			from: null,
			navigationMode: false,
		})
		expect(kinds(trace)).toEqual(['route', 'route'])
	})

	it('draws a leg without a path as a straight line from the previous point', () => {
		const trace = buildTourTraceGeoJSON({
			items,
			points,
			legs: [leg('a', 'ok', 45, 45.01), leg('b', 'unreachable', 0, 0)],
			from: null,
			navigationMode: false,
		})
		expect(kinds(trace)).toEqual(['route', 'noPath'])
		expect(trace.features[1]?.geometry).toEqual({
			type: 'LineString',
			coordinates: [
				[5, 45.01],
				[5, 45.02],
			],
		})
	})

	it('draws the straight line of a trip in progress without a path', () => {
		const trace = buildTourTraceGeoJSON({
			items,
			points,
			legs: [leg('a', 'ok', 45, 45.01)],
			from: null,
			navigationMode: true,
			trip: line(44.99, 45),
		})
		expect(kinds(trace)).toEqual(['noPath', 'route'])
		expect(trace.features[0]?.geometry).toEqual(line(44.99, 45))
	})

	it('draws nothing for a leg not computed', () => {
		const pending = { items, points, from: null, navigationMode: false }
		expect(buildTourTraceGeoJSON({ ...pending, legs: null }).features).toEqual([])
		const unavailable = [leg('a', 'unavailable', 0, 0), leg('b', 'ok', 45.01, 45.02)]
		expect(kinds(buildTourTraceGeoJSON({ ...pending, legs: unavailable }))).toEqual(['route'])
	})

	it('keeps only the next leg while navigating', () => {
		const trace = buildTourTraceGeoJSON({
			items,
			points,
			legs: [leg('a', 'ok', 45, 45.01), leg('b', 'ok', 45.01, 45.02)],
			from: null,
			navigationMode: true,
		})
		expect(trace.features).toHaveLength(1)
		expect(trace.features[0]?.geometry).toEqual(line(45, 45.01))
	})

	it('starts a first leg without a path at the Moyen when no POI is in progress', () => {
		const trace = buildTourTraceGeoJSON({
			items: [item('a', 'next')],
			points,
			legs: [leg('a', 'unreachable', 0, 0)],
			from: { lat: 44.99, lon: 5 },
			navigationMode: false,
		})
		expect(trace.features[0]?.geometry).toEqual(line(44.99, 45.01))
	})
})
