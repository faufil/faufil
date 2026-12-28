import type { RouteQuery } from '@faufil/domain'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { OrsRoutingProvider } from './routing'

const query: RouteQuery = {
	profile: 'pedestrian',
	from: { lat: 45.75, lon: 4.85 },
	to: { lat: 45.76, lon: 4.86 },
	avoidPolygons: [],
}

// The fetch used to be stubbed on the global and the module re-imported per test. That
// proved unreliable under CI load: when the stub did not take effect the real `fetch` ran
// against `http://ors.local` and its DNS timeout surfaced as `unavailable`, failing the
// two tests that assert `ok` — while every test asserting `unavailable` passed silently,
// because a genuinely failed call produces exactly that. Injecting the fetch removes the
// class of failure: no global is touched, and nothing here can reach the network.
function providerWith(fetchImpl: ReturnType<typeof vi.fn>) {
	return new OrsRoutingProvider('http://ors.local', fetchImpl)
}

describe('OrsRoutingProvider', () => {
	it('returns ok + geometry when ORS finds a route', async () => {
		const geometry = {
			type: 'LineString',
			coordinates: [
				[4.85, 45.75],
				[4.86, 45.76],
			],
		}
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(JSON.stringify({ features: [{ type: 'Feature', geometry }] }), {
				status: 200,
			}),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({
			status: 'ok',
			geometry,
			durationSeconds: null,
			distanceMeters: null,
			steps: [],
		})
	})

	it('parses durationSeconds/distanceMeters from ORS’s summary when present', async () => {
		const geometry = {
			type: 'LineString',
			coordinates: [
				[4.85, 45.75],
				[4.86, 45.76],
			],
		}
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(
				JSON.stringify({
					features: [
						{
							type: 'Feature',
							geometry,
							properties: { summary: { distance: 950, duration: 684.2 } },
						},
					],
				}),
				{ status: 200 },
			),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({
			status: 'ok',
			geometry,
			durationSeconds: 684.2,
			distanceMeters: 950,
			steps: [],
		})
	})

	it('parses turn-by-turn steps from ORS’s segments, flattening across segments and normalizing "-" names', async () => {
		const geometry = {
			type: 'LineString',
			coordinates: [
				[4.85, 45.75],
				[4.851, 45.751],
				[4.852, 45.752],
			],
		}
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(
				JSON.stringify({
					features: [
						{
							type: 'Feature',
							geometry,
							properties: {
								segments: [
									{
										steps: [
											{
												type: 11,
												instruction: 'Head north on Rue A',
												name: 'Rue A',
												distance: 111.2,
												duration: 80,
												way_points: [0, 1],
											},
											{
												type: 10,
												instruction: 'Arrive at your destination',
												name: '-',
												distance: 0,
												way_points: [2, 2],
											},
										],
									},
								],
							},
						},
					],
				}),
				{ status: 200 },
			),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result.status).toBe('ok')
		if (result.status !== 'ok') throw new Error('expected ok')
		expect(result.steps).toEqual([
			{
				type: 11,
				instruction: 'Head north on Rue A',
				name: 'Rue A',
				distanceMeters: 111.2,
				wayPoints: [0, 1],
			},
			{
				type: 10,
				instruction: 'Arrive at your destination',
				name: null,
				distanceMeters: 0,
				wayPoints: [2, 2],
			},
		])
	})

	it('drops a malformed step without discarding the otherwise-valid route', async () => {
		const geometry = {
			type: 'LineString',
			coordinates: [
				[4.85, 45.75],
				[4.86, 45.76],
			],
		}
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(
				JSON.stringify({
					features: [
						{
							type: 'Feature',
							geometry,
							properties: {
								segments: [
									{
										steps: [
											{
												type: 1,
												instruction: 'Turn right',
												name: 'X',
												distance: 50,
												way_points: [0, 1],
											},
											// missing way_points → dropped, route still returned
											{ type: 10, instruction: 'Arrive', name: '-', distance: 0 },
										],
									},
								],
							},
						},
					],
				}),
				{ status: 200 },
			),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result.status).toBe('ok')
		if (result.status !== 'ok') throw new Error('expected ok')
		expect(result.steps).toHaveLength(1)
		expect(result.steps[0]?.type).toBe(1)
	})

	it('sends the ORS profile, coordinates, and avoid_polygons in the request body', async () => {
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(
				JSON.stringify({
					features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [] } }],
				}),
				{ status: 200 },
			),
		)

		await providerWith(fetchImpl).route({
			...query,
			profile: 'vehicle',
			avoidPolygons: [
				{
					type: 'Polygon',
					coordinates: [
						[
							[1, 1],
							[2, 1],
							[2, 2],
							[1, 1],
						],
					],
				},
			],
		})

		expect(fetchImpl).toHaveBeenCalledWith(
			'http://ors.local/v2/directions/driving-car/geojson',
			expect.objectContaining({
				method: 'POST',
				body: expect.stringContaining('"avoid_polygons"'),
			}),
		)
		const body = JSON.parse(fetchImpl.mock.calls[0]?.[1]?.body as string)
		expect(body.coordinates).toEqual([
			[4.85, 45.75],
			[4.86, 45.76],
		])
	})

	it('returns not_found when ORS answers 404 (no route between the two points)', async () => {
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(JSON.stringify({ error: { code: 2010, message: 'no route found' } }), {
				status: 404,
			}),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({ status: 'not_found' })
	})

	it('returns unavailable when ORS answers with a server error', async () => {
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(new Response('boom', { status: 500 }))

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('returns unavailable when the ORS instance is unreachable', async () => {
		const fetchImpl = vi.fn()
		fetchImpl.mockRejectedValue(new Error('ECONNREFUSED'))

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('returns unavailable when ORS answers 200 with a degenerate (single-point) LineString', async () => {
		const fetchImpl = vi.fn()
		fetchImpl.mockResolvedValue(
			new Response(
				JSON.stringify({
					features: [
						{ type: 'Feature', geometry: { type: 'LineString', coordinates: [[4.85, 45.75]] } },
					],
				}),
				{ status: 200 },
			),
		)

		const result = await providerWith(fetchImpl).route(query)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('returns unavailable for nautical without ever calling ORS', async () => {
		const fetchImpl = vi.fn()

		const result = await providerWith(fetchImpl).route({ ...query, profile: 'nautical' })

		expect(result).toEqual({ status: 'unavailable' })
		expect(fetchImpl).not.toHaveBeenCalled()
	})
})

describe('routingProvider (env-resolved singleton)', () => {
	const originalOrsBaseUrl = process.env.ORS_BASE_URL

	beforeEach(() => {
		vi.resetModules()
	})

	afterEach(() => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		if (originalOrsBaseUrl === undefined) delete process.env.ORS_BASE_URL
		else process.env.ORS_BASE_URL = originalOrsBaseUrl
	})

	it('resolves to a provider that always answers unavailable when ORS_BASE_URL is unset', async () => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		delete process.env.ORS_BASE_URL

		const { routingProvider } = await import('./routing')
		const result = await routingProvider.route(query)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('resolves to an OrsRoutingProvider targeting ORS_BASE_URL when configured', async () => {
		process.env.ORS_BASE_URL = 'http://ors.local'

		const { routingProvider, OrsRoutingProvider } = await import('./routing')

		expect(routingProvider).toBeInstanceOf(OrsRoutingProvider)
	})
})

describe('checkRoutingCoverage', () => {
	const franceExtent = { west: -5.5, south: 41, east: 10, north: 51.5 }

	it('is unavailable when no extent is configured', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		const result = checkRoutingCoverage({ west: 5, south: 44, east: 6, north: 45 }, null)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('is unavailable when the Operation has no declared Périmètre', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		const result = checkRoutingCoverage(null, franceExtent)

		expect(result).toEqual({ status: 'unavailable' })
	})

	it('is covered when the Périmètre lies entirely within the extent', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		const result = checkRoutingCoverage({ west: 5, south: 44, east: 6, north: 45 }, franceExtent)

		expect(result).toEqual({ status: 'ok', covered: true })
	})

	it('is covered when the Périmètre exactly matches the extent (bounds inclusive)', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		const result = checkRoutingCoverage(franceExtent, franceExtent)

		expect(result).toEqual({ status: 'ok', covered: true })
	})

	it('is not covered when the Périmètre only partially overlaps the extent', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		// Straddles the eastern edge of France — Geneva-ish.
		const result = checkRoutingCoverage({ west: 5, south: 44, east: 12, north: 45 }, franceExtent)

		expect(result).toEqual({ status: 'ok', covered: false })
	})

	it('is not covered when the Périmètre lies entirely outside the extent', async () => {
		const { checkRoutingCoverage } = await import('./routing')

		const result = checkRoutingCoverage({ west: 20, south: 50, east: 21, north: 51 }, franceExtent)

		expect(result).toEqual({ status: 'ok', covered: false })
	})
})

describe('orsCoverageExtent (env-resolved)', () => {
	const originalExtent = process.env.ORS_COVERAGE_EXTENT

	beforeEach(() => {
		vi.resetModules()
	})

	afterEach(() => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		if (originalExtent === undefined) delete process.env.ORS_COVERAGE_EXTENT
		else process.env.ORS_COVERAGE_EXTENT = originalExtent
	})

	it('is null when ORS_COVERAGE_EXTENT is unset', async () => {
		// biome-ignore lint/performance/noDelete: process.env.X = undefined stringifies to "undefined" in Node, it doesn't unset the var
		delete process.env.ORS_COVERAGE_EXTENT

		const { orsCoverageExtent } = await import('./routing')

		expect(orsCoverageExtent).toBeNull()
	})

	it('parses a well-formed "west,south,east,north" value', async () => {
		process.env.ORS_COVERAGE_EXTENT = '-5.5,41,10,51.5'

		const { orsCoverageExtent } = await import('./routing')

		expect(orsCoverageExtent).toEqual({ west: -5.5, south: 41, east: 10, north: 51.5 })
	})

	it('is null when the configured value is malformed', async () => {
		process.env.ORS_COVERAGE_EXTENT = 'not-a-bbox'

		const { orsCoverageExtent } = await import('./routing')

		expect(orsCoverageExtent).toBeNull()
	})
})
