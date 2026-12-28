import { describe, expect, it } from 'vitest'

import { OrsMatrixProvider } from './routing-matrix'
import { planMatrixBlocks } from './routing-matrix-blocks'

const range = (from: number, to: number) =>
	Array.from({ length: to - from }, (_, index) => from + index)

describe('planMatrixBlocks with rows and columns', () => {
	it('keeps the Répartition square blocks when no rows or columns are given', () => {
		expect(planMatrixBlocks(3, 2500)).toEqual([{ sources: [0, 1, 2], destinations: [0, 1, 2] }])
		expect(planMatrixBlocks(70, 2500)).toEqual([
			{ sources: range(0, 35), destinations: range(0, 70) },
			{ sources: range(35, 70), destinations: range(0, 70) },
		])
	})

	it('cuts 100 rows × 100 columns into four calls of 25 × 100 (ORS refuses 10 000 trips)', () => {
		const blocks = planMatrixBlocks(100, 2500)
		expect(blocks).toHaveLength(4)
		for (const block of blocks) {
			expect(block.sources).toHaveLength(25)
			expect(block.destinations).toEqual(range(0, 100))
		}
	})

	it('asks only the given rows and columns, each pair once', () => {
		const sources = [1, 4, 6]
		const blocks = planMatrixBlocks(8, 4, sources, range(0, 8))
		const pairs = blocks.flatMap((block) =>
			block.sources.flatMap((source) => block.destinations.map((to) => `${source}-${to}`)),
		)
		expect(new Set(pairs).size).toBe(pairs.length)
		expect(pairs.sort()).toEqual(
			sources.flatMap((s) => range(0, 8).map((to) => `${s}-${to}`)).sort(),
		)
		for (const block of blocks) {
			expect(block.sources.length * block.destinations.length).toBeLessThanOrEqual(4)
		}
	})

	it('asks nothing for no row or no column', () => {
		expect(planMatrixBlocks(5, 2500, [], [0])).toEqual([])
		expect(planMatrixBlocks(5, 2500, [0], [])).toEqual([])
	})
})

describe('OrsMatrixProvider with rows and columns', () => {
	const locations = [
		{ key: 'a', lat: 45.1, lon: 4.1 },
		{ key: 'b', lat: 45.2, lon: 4.2 },
		{ key: 'c', lat: 45.3, lon: 4.3 },
	]

	it('sends only the rows asked and leaves the other cells empty', async () => {
		const bodies: { sources: number[]; destinations: number[] }[] = []
		const provider = new OrsMatrixProvider('http://ors.local', async (_url, init) => {
			const body = JSON.parse(String(init?.body))
			bodies.push(body)
			const cells = body.sources.map(() => body.destinations.map(() => 7))
			return Response.json({ durations: cells, distances: cells })
		})
		const result = await provider.matrix({
			profile: 'pedestrian',
			locations,
			avoidPolygons: [],
			sources: [2],
			destinations: [0, 1, 2],
		})
		expect(bodies).toEqual([expect.objectContaining({ sources: [2], destinations: [0, 1, 2] })])
		expect(result).toMatchObject({
			status: 'ok',
			durations: [
				[0, null, null],
				[null, 0, null],
				[7, 7, 0],
			],
		})
	})

	it('flags a matrix ORS failed on one point it could not find (6099)', async () => {
		const provider = new OrsMatrixProvider('http://ors.local', async () =>
			Response.json(
				{ error: { code: 6099, message: 'Some target nodes could not be found' } },
				{ status: 500 },
			),
		)
		const silenced = console.error
		console.error = () => {}
		try {
			expect(await provider.matrix({ profile: 'vehicle', locations, avoidPolygons: [] })).toEqual({
				status: 'unavailable',
				unreachablePoint: true,
			})
		} finally {
			console.error = silenced
		}
	})
})
