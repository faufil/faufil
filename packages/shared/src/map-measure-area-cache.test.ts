import type { ZoneGeometry } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type AreaRequest,
	type AreaTicket,
	createAccessAreaCache,
	settleWithin,
} from './map-measure-area-cache'
import type { IsochroneQuery, IsochroneResult } from './reachable-area'
import { createReachableAreaService } from './reachable-area'

const polygon: ZoneGeometry = {
	type: 'Polygon',
	coordinates: [
		[
			[5, 45],
			[5.01, 45],
			[5.01, 45.01],
			[5, 45],
		],
	],
}
const avoid = { polygons: [], key: 'none' }
const takenAt = new Date('2026-12-28T10:00:00Z')

// 0.00045° of latitude is about 50 m.
function request(overrides: Partial<AreaRequest> = {}): AreaRequest {
	return {
		assetId: 'walker',
		orsProfile: 'foot-walking',
		sameAreaMeters: 100,
		lat: 45,
		lon: 5,
		positionAt: takenAt,
		minutes: 10,
		avoid,
		...overrides,
	}
}

// An ORS that answers only when told to, and counts what runs at once.
function heldProvider() {
	const held: { query: IsochroneQuery; answer: (result: IsochroneResult) => void }[] = []
	let running = 0
	let mostAtOnce = 0
	const provider = {
		isochrone(query: IsochroneQuery) {
			running++
			mostAtOnce = Math.max(mostAtOnce, running)
			return new Promise<IsochroneResult>((resolve) => {
				held.push({
					query,
					answer: (result) => {
						running--
						resolve(result)
					},
				})
			})
		},
	}
	return { provider, held, mostAtOnce: () => mostAtOnce }
}

function instantProvider(answer: (query: IsochroneQuery) => IsochroneResult = () => ok) {
	const calls: IsochroneQuery[] = []
	return {
		calls,
		provider: {
			isochrone: async (query: IsochroneQuery) => {
				calls.push(query)
				return answer(query)
			},
		},
	}
}

const ok: IsochroneResult = { status: 'ok', polygon }
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('createAccessAreaCache', () => {
	it('keeps the zone of a Moyen that moved 50 m, without calling ORS again', async () => {
		const { calls, provider } = instantProvider()
		const cache = createAccessAreaCache({ provider })
		await cache.request(request()).value
		const moved = cache.request(request({ lat: 45.00045, positionAt: new Date() }))
		expect(await moved.value).toEqual({ status: 'ok', polygon, avoidIgnored: false })
		expect(moved.positionAt).toEqual(takenAt)
		expect(calls).toHaveLength(1)
	})

	it('shares a zone between workstations and between Moyens at the same place', async () => {
		const { calls, provider } = instantProvider()
		const cache = createAccessAreaCache({ provider })
		await Promise.all([
			cache.request(request()).value,
			cache.request(request()).value,
			cache.request(request({ assetId: 'other' })).value,
		])
		expect(calls).toHaveLength(1)
	})

	it('computes a new zone for a Moyen at most once a minute, however far it moved', async () => {
		let clock = 0
		const { calls, provider } = instantProvider()
		const cache = createAccessAreaCache({ provider, now: () => clock })
		await cache.request(request()).value
		clock = 30_000
		const far = { lat: 45.01, positionAt: new Date(takenAt.getTime() + 30_000) }
		expect(cache.request(request(far)).positionAt).toEqual(takenAt)
		expect(calls).toHaveLength(1)
		clock = 60_000
		const recomputed = cache.request(request(far))
		await recomputed.value
		expect(recomputed.positionAt).toEqual(far.positionAt)
		expect(calls).toHaveLength(2)
	})

	it('forgets a zone after 10 minutes', async () => {
		let clock = 0
		const { calls, provider } = instantProvider()
		const cache = createAccessAreaCache({ provider, now: () => clock })
		await cache.request(request()).value
		clock = 10 * 60_000
		await cache.request(request()).value
		expect(calls).toHaveLength(2)
	})

	it('asks ORS again after a failure', async () => {
		let failures = 1
		const { calls, provider } = instantProvider(() =>
			failures-- > 0 ? { status: 'unavailable' } : ok,
		)
		const cache = createAccessAreaCache({ provider })
		expect(await cache.request(request()).value).toEqual({ status: 'unavailable' })
		await tick()
		expect((await cache.request(request()).value).status).toBe('ok')
		expect(calls).toHaveLength(2)
	})

	it('builds the zone without the zones to avoid when ORS cannot with them, and says so', async () => {
		const zone = { polygons: [polygon], key: 'zone' }
		const { calls, provider } = instantProvider((query) =>
			query.avoidPolygons?.length ? { status: 'unavailable', cannotBuild: true } : ok,
		)
		const cache = createAccessAreaCache({ provider })
		expect(await cache.request(request({ avoid: zone })).value).toEqual({
			status: 'ok',
			polygon,
			avoidIgnored: true,
		})
		expect(calls.map((query) => query.avoidPolygons)).toEqual([[polygon], []])
	})

	it('never computes more than 2 zones at once for 30 Moyens and 3 durations', async () => {
		const { provider, held, mostAtOnce } = heldProvider()
		const cache = createAccessAreaCache({ provider })
		const tickets: AreaTicket[] = []
		for (let index = 0; index < 30; index++) {
			for (const minutes of [5, 15, 30]) {
				tickets.push(
					cache.request(request({ assetId: `m${index}`, lat: 45 + index / 100, minutes })),
				)
			}
		}

		// Meanwhile, the zone théorique of a lost Moyen has its own queue and passes at once.
		const theoretical = instantProvider()
		const reachable = createReachableAreaService(theoretical.provider)
		const lost = await reachable.compute({
			assetId: 'lost',
			profile: 'pedestrian',
			statusCode: 'available',
			lat: 45,
			lon: 5,
			speed: 1,
			lastCapturedAt: new Date(Date.now() - 18 * 60_000),
			now: new Date(),
		})
		expect(lost.status).toBe('ok')

		let answered = 0
		while (answered < 90) {
			await tick()
			const next = held[answered]
			if (!next) continue
			expect(held.length - answered).toBeLessThanOrEqual(2)
			next.answer(ok)
			answered++
		}
		await Promise.all(tickets.map((ticket) => ticket.value))
		expect(mostAtOnce()).toBe(2)
	})

	it('drops waiting work that nobody asks for any more, before it reaches ORS', async () => {
		let clock = 0
		const { provider, held } = heldProvider()
		const cache = createAccessAreaCache({ provider, now: () => clock })
		const tickets = [0, 1, 2, 3].map((index) =>
			cache.request(request({ assetId: `m${index}`, lat: 45 + index / 100 })),
		)
		await tick()
		expect(held).toHaveLength(2)
		clock = 16_000 // the app closed the panel: nobody asked again
		for (const waiting of held) waiting.answer(ok)
		const outcomes = await Promise.all(tickets.map((ticket) => ticket.value))
		expect(outcomes.map((outcome) => outcome.status)).toEqual([
			'ok',
			'ok',
			'abandoned',
			'abandoned',
		])
		expect(held).toHaveLength(2)
	})

	it('replaces a zone still waiting for a Moyen that moved, never stacks it', async () => {
		const { provider, held } = heldProvider()
		const cache = createAccessAreaCache({ provider })
		cache.request(request({ assetId: 'a' }))
		cache.request(request({ assetId: 'b', lat: 45.1 }))
		const before = cache.request(request({ assetId: 'c', lat: 45.2 }))
		const after = cache.request(request({ assetId: 'c', lat: 45.3 }))
		await tick()
		for (const waiting of held.splice(0)) waiting.answer(ok)
		expect(await before.value).toEqual({ status: 'abandoned' })
		await tick()
		expect(held.map(({ query }) => query.from)).toEqual([{ lat: 45.3, lon: 5 }])
		held[0]?.answer(ok)
		expect((await after.value).status).toBe('ok')
	})
})

describe('settleWithin', () => {
	it('stops waiting after the time given and leaves the rest pending', async () => {
		const { provider, held } = heldProvider()
		const cache = createAccessAreaCache({ provider })
		const ready = cache.request(request({ assetId: 'a' }))
		const slow = cache.request(request({ assetId: 'b', lat: 45.1 }))
		await tick()
		held[0]?.answer(ok)
		const started = Date.now()
		await settleWithin([ready, slow], 30)
		expect(Date.now() - started).toBeLessThan(1000)
		expect(ready.settled()?.status).toBe('ok')
		expect(slow.settled()).toBeNull()
		held[1]?.answer(ok)
	})
})
