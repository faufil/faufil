import { ROUTE_DEVIATION_METERS, type RouteGeometry } from '@faufil/domain'

import { findRouteDeviation } from './route-deviation'

// Off the route without network: how far, and the dashed line to the route.

// A route along the meridian 2° E, from 48° N northward.
const ROUTE: RouteGeometry = {
	type: 'LineString',
	coordinates: [
		[2, 48],
		[2, 48.01],
	],
}
// One thousandth of a degree of longitude at 48° N is ~74.4 m.
const east = (meters: number) => ({ lat: 48.005, lon: 2 + meters / 74_400 })

describe('findRouteDeviation', () => {
	it('says nothing with network: the server makes a new route', () => {
		expect(findRouteDeviation({ geometry: ROUTE, position: east(300), offline: false })).toBeNull()
	})

	it('says nothing on the route, up to the recalculation threshold', () => {
		const near = east(ROUTE_DEVIATION_METERS - 10)
		expect(findRouteDeviation({ geometry: ROUTE, position: near, offline: true })).toBeNull()
	})

	it('gives the distance and a line to the nearest point of the route beyond it', () => {
		const deviation = findRouteDeviation({ geometry: ROUTE, position: east(250), offline: true })
		expect(deviation?.distanceMeters).toBeGreaterThan(240)
		expect(deviation?.distanceMeters).toBeLessThan(260)
		const [from, to] = deviation?.line.features[0]?.geometry.coordinates ?? []
		expect(from).toEqual([east(250).lon, 48.005])
		expect(to?.[0]).toBeCloseTo(2)
		expect(to?.[1]).toBeCloseTo(48.005)
	})

	it('stays off the route through GPS jitter around the threshold', () => {
		const jitter = east(ROUTE_DEVIATION_METERS - 10)
		const args = { geometry: ROUTE, position: jitter, offline: true }
		expect(findRouteDeviation({ ...args, wasOff: true })).not.toBeNull()
		expect(findRouteDeviation({ ...args, position: east(30), wasOff: true })).toBeNull()
	})

	it('says nothing without a route or a position', () => {
		expect(findRouteDeviation({ geometry: null, position: east(300), offline: true })).toBeNull()
		expect(findRouteDeviation({ geometry: ROUTE, position: null, offline: true })).toBeNull()
	})
})
