import { describe, expect, it } from 'vitest'

import { OrsMatrixProvider, planMatrixBlocks } from './routing-matrix'

describe('planMatrixBlocks', () => {
	it('covers every cell exactly once and stays under the route limit', () => {
		for (const [size, max] of [
			[1, 2500],
			[51, 2500],
			[70, 2500],
			[7, 10],
			[3, 2],
		] as const) {
			const seen = new Set<string>()
			for (const block of planMatrixBlocks(size, max)) {
				expect(block.sources.length * block.destinations.length).toBeLessThanOrEqual(
					Math.max(max, 1),
				)
				for (const s of block.sources) for (const d of block.destinations) seen.add(`${s}-${d}`)
			}
			expect(seen.size).toBe(size * size)
		}
	})

	it('needs one request for a 50 x 50 matrix and several above it', () => {
		expect(planMatrixBlocks(50, 2500)).toHaveLength(1)
		expect(planMatrixBlocks(70, 2500).length).toBeGreaterThan(1)
	})
})

const locations = [
	{ key: 'a', lat: 48, lon: 2 },
	{ key: 'b', lat: 48.1, lon: 2 },
	{ key: 'c', lat: 48.2, lon: 2 },
]

describe('OrsMatrixProvider', () => {
	it('calls /v2/matrix/{profile} and keeps null cells as null', async () => {
		const calls: { url: string; body: Record<string, unknown> }[] = []
		const provider = new OrsMatrixProvider('http://ors.local', async (url, init) => {
			calls.push({ url, body: JSON.parse(String(init?.body)) })
			return Response.json({
				durations: [
					[0, 10, null],
					[10, 0, 5],
					[null, 5, 0],
				],
				distances: [
					[0, 100, null],
					[100, 0, 50],
					[null, 50, 0],
				],
			})
		})
		const result = await provider.matrix({ profile: 'vehicle', locations, avoidPolygons: [] })
		expect(calls).toHaveLength(1)
		expect(calls[0]?.url).toBe('http://ors.local/v2/matrix/driving-car')
		expect(calls[0]?.body.locations).toEqual([
			[2, 48],
			[2, 48.1],
			[2, 48.2],
		])
		expect(calls[0]?.body.options).toBeUndefined()
		expect(result).toMatchObject({ status: 'ok', keys: ['a', 'b', 'c'] })
		if (result.status === 'ok') {
			expect(result.durations[0]?.[2]).toBeNull()
			expect(result.durations[1]?.[2]).toBe(5)
			expect(result.distances[1]?.[0]).toBe(100)
		}
	})

	it('sends the forbidden areas as avoid_polygons', async () => {
		let body: { options?: { avoid_polygons?: unknown } } = {}
		const provider = new OrsMatrixProvider('http://ors.local', async (_url, init) => {
			body = JSON.parse(String(init?.body))
			return Response.json({ durations: [[0]], distances: [[0]] })
		})
		await provider.matrix({
			profile: 'pedestrian',
			locations: [locations[0] as (typeof locations)[number]],
			avoidPolygons: [
				{
					type: 'Polygon',
					coordinates: [
						[
							[0, 0],
							[0, 1],
							[1, 1],
							[0, 0],
						],
					],
				},
			],
		})
		expect(body.options?.avoid_polygons).toMatchObject({ type: 'Polygon' })
	})

	it('assembles a matrix cut into blocks', async () => {
		let requests = 0
		const provider = new OrsMatrixProvider(
			'http://ors.local',
			async (_url, init) => {
				requests++
				const { sources, destinations } = JSON.parse(String(init?.body)) as {
					sources: number[]
					destinations: number[]
				}
				const cell = (s: number, d: number) => s * 10 + d
				return Response.json({
					durations: sources.map((s) => destinations.map((d) => cell(s, d))),
					distances: sources.map((s) => destinations.map((d) => cell(s, d) * 2)),
				})
			},
			4,
		)
		const result = await provider.matrix({ profile: 'vehicle', locations, avoidPolygons: [] })
		expect(requests).toBeGreaterThan(1)
		expect(result.status).toBe('ok')
		if (result.status === 'ok') {
			expect(result.durations).toEqual([
				[0, 1, 2],
				[10, 0, 12],
				[20, 21, 0],
			])
			expect(result.distances[2]?.[1]).toBe(42)
		}
	})

	it('answers unavailable on a profile without a graph, an HTTP error or a network failure', async () => {
		const ok = (fetchImpl: ConstructorParameters<typeof OrsMatrixProvider>[1]) =>
			new OrsMatrixProvider('http://ors.local', fetchImpl).matrix({
				profile: 'vehicle',
				locations,
				avoidPolygons: [],
			})
		expect(await ok(async () => new Response('', { status: 404 }))).toEqual({
			status: 'unavailable',
		})
		expect(await ok(async () => new Response('', { status: 500 }))).toEqual({
			status: 'unavailable',
		})
		expect(
			await ok(async () => {
				throw new Error('down')
			}),
		).toEqual({ status: 'unavailable' })
		expect(await ok(async () => Response.json({ nope: true }))).toEqual({ status: 'unavailable' })
		expect(
			await new OrsMatrixProvider('http://ors.local', async () => Response.json({})).matrix({
				profile: 'nautical',
				locations,
				avoidPolygons: [],
			}),
		).toEqual({ status: 'unavailable' })
	})
})
