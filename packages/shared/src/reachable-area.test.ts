import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
	type IsochroneProvider,
	OrsIsochroneProvider,
	type ReachableAreaInput,
	createLimiter,
	createReachableAreaService,
} from './reachable-area'

const NOW = new Date('2026-12-23T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)

const polygon = {
	type: 'Polygon' as const,
	coordinates: [
		[
			[2.3, 48.8],
			[2.4, 48.8],
			[2.4, 48.9],
			[2.3, 48.8],
		],
	] as [number, number][][],
}

function isochroneResponse() {
	return Response.json({
		type: 'FeatureCollection',
		features: [{ type: 'Feature', geometry: polygon, properties: { value: 1200 } }],
	})
}

function input(overrides: Partial<ReachableAreaInput> = {}): ReachableAreaInput {
	return {
		assetId: '00000000-0000-4000-8000-000000000001',
		profile: 'pedestrian',
		statusCode: 'available',
		lat: 48.85,
		lon: 2.35,
		speed: 1.2,
		lastCapturedAt: minutesAgo(18),
		now: NOW,
		...overrides,
	}
}

function fakeProvider(): IsochroneProvider & { calls: unknown[] } {
	const calls: unknown[] = []
	return {
		calls,
		async isochrone(query) {
			calls.push(query)
			return { status: 'ok', polygon }
		},
	}
}

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	vi.restoreAllMocks()
})

describe('OrsIsochroneProvider', () => {
	it('asks ORS for one time isochrone from one point and reads its polygon', async () => {
		const fetchImpl = vi.fn(async () => isochroneResponse())
		const provider = new OrsIsochroneProvider('http://ors.local', fetchImpl)
		const result = await provider.isochrone({
			orsProfile: 'foot-walking',
			from: { lat: 48.85, lon: 2.35 },
			minutes: 20,
		})
		expect(result).toEqual({ status: 'ok', polygon })
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
		expect(url).toBe('http://ors.local/v2/isochrones/foot-walking')
		expect(JSON.parse(String(init.body))).toEqual({
			locations: [[2.35, 48.85]],
			range: [1200],
			range_type: 'time',
		})
	})

	it('is unavailable, with a log line without coordinates, when ORS refuses', async () => {
		const provider = new OrsIsochroneProvider('http://ors.local', async () =>
			Response.json(
				{ error: { code: 3099, message: 'Profile driving-hgv not found near 2.351234 48.85' } },
				{ status: 400 },
			),
		)
		expect(
			await provider.isochrone({
				orsProfile: 'driving-hgv',
				from: { lat: 48.85, lon: 2.35 },
				minutes: 30,
			}),
		).toEqual({ status: 'unavailable' })
		const line = String(vi.mocked(console.error).mock.calls[0]?.[0])
		for (const part of ['isochrone', 'driving-hgv', '30 min', 'HTTP 400', 'code 3099']) {
			expect(line).toContain(part)
		}
		expect(line).not.toMatch(/\d[.,]\d/)
	})

	it('is unavailable when ORS cannot be reached or answers without a polygon', async () => {
		const query = { orsProfile: 'driving-car', from: { lat: 48.85, lon: 2.35 }, minutes: 10 }
		const unreachable = new OrsIsochroneProvider('http://ors.local', async () => {
			throw new Error('connect ECONNREFUSED')
		})
		expect(await unreachable.isochrone(query)).toEqual({ status: 'unavailable' })
		const empty = new OrsIsochroneProvider('http://ors.local', async () =>
			Response.json({ features: [] }),
		)
		expect(await empty.isochrone(query)).toEqual({ status: 'unavailable' })
		expect(console.error).toHaveBeenCalledTimes(2)
	})
})

describe('reachable area', () => {
	it('is none without calling ORS: fresh, Pause, Hors service, or past the profile duration', async () => {
		const provider = fakeProvider()
		const service = createReachableAreaService(provider)
		for (const overrides of [
			{ lastCapturedAt: minutesAgo(1) },
			{ statusCode: 'unavailable' as const },
			{ statusCode: 'out_of_service' as const },
			{ lastCapturedAt: minutesAgo(181) },
			{ profile: 'vehicle' as const, lastCapturedAt: minutesAgo(61) },
		]) {
			expect(await service.compute(input(overrides))).toEqual({ status: 'none' })
		}
		expect(provider.calls).toHaveLength(0)
	})

	it('gives a 20-minute foot-walking isochrone for a pedestrian seen 18 minutes ago', async () => {
		const provider = fakeProvider()
		const service = createReachableAreaService(provider)
		expect(await service.compute(input())).toEqual({ status: 'ok', polygon, minutes: 20 })
		expect(provider.calls).toEqual([
			{ orsProfile: 'foot-walking', from: { lat: 48.85, lon: 2.35 }, minutes: 20 },
		])
	})

	it('makes one ORS call for two identical requests, even at the same time', async () => {
		const provider = fakeProvider()
		const service = createReachableAreaService(provider)
		await Promise.all([service.compute(input()), service.compute(input())])
		await service.compute(input({ now: new Date(NOW.getTime() + 60_000) }))
		expect(provider.calls).toHaveLength(1)
	})

	it('calls again for a new position or a new step', async () => {
		const provider = fakeProvider()
		const service = createReachableAreaService(provider)
		await service.compute(input())
		await service.compute(input({ lastCapturedAt: minutesAgo(17), lat: 48.86 }))
		await service.compute(input({ now: new Date(NOW.getTime() + 5 * 60_000) }))
		expect(provider.calls).toHaveLength(3)
	})

	it('does not keep a failure: the next request asks ORS again', async () => {
		let fail = true
		const calls: unknown[] = []
		const service = createReachableAreaService({
			async isochrone(query) {
				calls.push(query)
				return fail ? { status: 'unavailable' } : { status: 'ok', polygon }
			},
		})
		expect((await service.compute(input())).status).toBe('circle')
		fail = false
		expect((await service.compute(input())).status).toBe('ok')
		expect(calls).toHaveLength(2)
	})

	it('runs at most two ORS isochrones at a time', async () => {
		let running = 0
		let peak = 0
		const service = createReachableAreaService({
			async isochrone() {
				running++
				peak = Math.max(peak, running)
				await new Promise((resolve) => setTimeout(resolve, 5))
				running--
				return { status: 'ok', polygon }
			},
		})
		await Promise.all(
			[1, 2, 3, 4, 5].map((n) =>
				service.compute(input({ assetId: `00000000-0000-4000-8000-00000000000${n}` })),
			),
		)
		expect(peak).toBe(2)
	})

	it('hands a freed slot to the waiting isochrone, never to a newcomer in the same tick', async () => {
		const limit = createLimiter(2)
		let running = 0
		let peak = 0
		const finishers: (() => void)[] = []
		const task = () =>
			new Promise<void>((resolve) => {
				running++
				peak = Math.max(peak, running)
				finishers.push(() => {
					running--
					resolve()
				})
			})
		void limit(task)
		void limit(task)
		void limit(task)
		await Promise.resolve()
		expect(finishers).toHaveLength(2)
		finishers[0]?.()
		for (let tick = 0; tick < 10; tick++) {
			await Promise.resolve()
			void limit(task)
		}
		expect(peak).toBe(2)
	})

	it('falls back to a circle of last speed × age when ORS fails or is absent', async () => {
		const failing = createReachableAreaService({
			async isochrone() {
				return { status: 'unavailable' }
			},
		})
		expect(await failing.compute(input({ speed: 2 }))).toEqual({
			status: 'circle',
			radiusMeters: 2 * 18 * 60,
		})
		const absent = createReachableAreaService(null)
		expect(await absent.compute(input({ speed: 2 }))).toEqual({
			status: 'circle',
			radiusMeters: 2 * 18 * 60,
		})
	})

	it('draws a circle for nautical without calling ORS, and none without a usable speed', async () => {
		const provider = fakeProvider()
		const service = createReachableAreaService(provider)
		expect(await service.compute(input({ profile: 'nautical', speed: 5 }))).toEqual({
			status: 'circle',
			radiusMeters: 5 * 18 * 60,
		})
		expect(await service.compute(input({ profile: 'nautical', speed: null }))).toEqual({
			status: 'none',
		})
		expect(await service.compute(input({ profile: 'aerial', speed: 0.3 }))).toEqual({
			status: 'none',
		})
		expect(provider.calls).toHaveLength(0)
	})

	it('draws a circle for heavy_vehicle when the instance has no driving-hgv profile', async () => {
		const service = createReachableAreaService(
			new OrsIsochroneProvider('http://ors.local', async () =>
				Response.json(
					{ error: { code: 3006, message: 'Unsupported profile driving-hgv' } },
					{ status: 400 },
				),
			),
		)
		expect(
			await service.compute(
				input({ profile: 'heavy_vehicle', speed: 10, lastCapturedAt: minutesAgo(10) }),
			),
		).toEqual({ status: 'circle', radiusMeters: 6000 })
	})
})
