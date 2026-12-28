import { alerts, db, eq, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { evaluateSoloOutings } from '../solo-outing-watch'
import { type SoloOutingSetUp, setUpSoloOuting, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

afterEach(() => {
	vi.useRealTimers()
})

const MINUTE = 60_000

// « Immobilité » : the phone reports when it stops and starts moving
// again, the server holds the deadline. The evaluation takes the clock as an argument and
// the procedures read a faked `Date`, so the scenarios run on a simulated clock.

async function noMovementAlerts(soloOutingId: string) {
	const rows = await db.select().from(alerts).where(eq(alerts.soloOutingId, soloOutingId))
	return rows.filter((alert) => alert.cause === 'no_movement')
}

async function setUp({ detection = true }: { detection?: boolean } = {}) {
	const s = await setUpSoloOuting()
	if (detection) {
		await s.admin.operation.update({ id: s.operation.id, soloNoMovementEnabled: true })
	}
	return s
}

function at(time: number) {
	vi.useFakeTimers({ toFake: ['Date'] })
	vi.setSystemTime(new Date(time))
}

function report(
	s: SoloOutingSetUp,
	id: string,
	state: 'still' | 'moving',
	clientId: string = crypto.randomUUID(),
	ageSeconds = 0,
) {
	return s.crew.soloOuting.reportMotion({ id, clientId, state, ageSeconds })
}

describe('soloOuting.start, no-movement delay', () => {
	it('copies the Operation delay when the detection is on', async () => {
		const s = await setUp()
		expect(await startOuting(s)).toMatchObject({ noMovementMinutes: 15, stillSince: null })
	})

	it('takes a delay, or null to leave the Sortie unwatched', async () => {
		const s = await setUp()
		const outing = await s.crew.soloOuting.start({
			operationId: s.operation.id,
			plannedDurationMinutes: 60,
			noMovementMinutes: null,
		})
		expect(outing.noMovementMinutes).toBeNull()
	})

	it('refuses a delay when the Operation has not turned the detection on', async () => {
		const s = await setUp({ detection: false })
		await expect(
			s.crew.soloOuting.start({
				operationId: s.operation.id,
				plannedDurationMinutes: 60,
				noMovementMinutes: 20,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('starts as before for an App Terrain that knows nothing of it', async () => {
		const s = await setUp({ detection: false })
		const outing = await startOuting(s)
		expect(outing.noMovementMinutes).toBeNull()
		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + 20 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
	})
})

describe('no_movement Alerte', () => {
	it('opens one at still + delay + grace, and only one', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')

		await evaluateSoloOutings(new Date(t + 19 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
		await evaluateSoloOutings(new Date(t + 20 * MINUTE))
		await evaluateSoloOutings(new Date(t + 21 * MINUTE))
		const raised = await noMovementAlerts(outing.id)
		expect(raised).toHaveLength(1)
		expect(raised[0]).toMatchObject({ state: 'open', userId: s.userId, assetId: s.asset.id })
	})

	it('dates the signal by its age, not by the phone clock', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + 5 * MINUTE
		// Seen still at t, sent 3 minutes later.
		at(t + 3 * MINUTE)
		const reported = await report(s, outing.id, 'still', undefined, 180)
		expect(reported.stillSince?.getTime()).toBe(t)
	})

	it('is cancelled by a movement before the deadline', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		at(t + 10 * MINUTE)
		await report(s, outing.id, 'moving')

		await evaluateSoloOutings(new Date(t + 20 * MINUTE))
		await evaluateSoloOutings(new Date(t + 40 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
	})

	it('starts the delay again after a Check-in while the phone stays still', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		at(t + 16 * MINUTE)
		await s.crew.soloOuting.checkIn({ id: outing.id, clientId: crypto.randomUUID() })

		await evaluateSoloOutings(new Date(t + 35 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
		await evaluateSoloOutings(new Date(t + 36 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(1)
	})

	it('stays open on a movement, and closes with news_received on a Check-in', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		await evaluateSoloOutings(new Date(t + 20 * MINUTE))

		at(t + 22 * MINUTE)
		await report(s, outing.id, 'moving')
		await evaluateSoloOutings(new Date(t + 23 * MINUTE))
		expect((await noMovementAlerts(outing.id))[0]?.state).toBe('open')

		at(t + 24 * MINUTE)
		await s.crew.soloOuting.checkIn({ id: outing.id, clientId: crypto.randomUUID() })
		expect((await noMovementAlerts(outing.id))[0]).toMatchObject({
			state: 'closed',
			closeReason: 'news_received',
		})
	})

	it('closes with outing_ended when the Sortie ends', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		await evaluateSoloOutings(new Date(t + 20 * MINUTE))
		await s.crew.soloOuting.end({ id: outing.id })
		expect((await noMovementAlerts(outing.id))[0]?.closeReason).toBe('outing_ended')
	})

	it('ignores a replayed signal, and one older than the last handled', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		const still = crypto.randomUUID()
		await report(s, outing.id, 'still', still)
		at(t + 5 * MINUTE)
		const moving = await report(s, outing.id, 'moving')
		expect(moving.stillSince).toBeNull()

		// The outbox sends the first signal again, then a signal seen before the movement.
		at(t + 6 * MINUTE)
		expect((await report(s, outing.id, 'still', still)).stillSince).toBeNull()
		expect((await report(s, outing.id, 'still', undefined, 120)).stillSince).toBeNull()
		await evaluateSoloOutings(new Date(t + 30 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
	})

	it('is suspended during a Pause, and counts from zero once it ends', async () => {
		const s = await setUp()
		const statuses = await s.admin.assetStatus.list({ operationId: s.operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		const available = statuses.find((status) => status.code === 'available')
		if (!unavailable || !available) throw new Error('statuses not seeded')
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		await s.crew.asset.setMyStatus({ operationId: s.operation.id, statusId: unavailable.id })

		await evaluateSoloOutings(new Date(t + 20 * MINUTE))
		await evaluateSoloOutings(new Date(t + 30 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)

		await s.crew.asset.setMyStatus({ operationId: s.operation.id, statusId: available.id })
		await evaluateSoloOutings(new Date(t + 49 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
		await evaluateSoloOutings(new Date(t + 50 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(1)
	})

	it('is suspended during an announced absence of network', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		const announced = await s.crew.soloOuting.announceNoNetwork({
			id: outing.id,
			durationMinutes: 60,
		})
		const until = announced.noNetworkUntil?.getTime() ?? 0

		await evaluateSoloOutings(new Date(t + 30 * MINUTE))
		await evaluateSoloOutings(new Date(until + 19 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
		await evaluateSoloOutings(new Date(until + 20 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(1)
	})

	it('does nothing when the Operation turns the detection off', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await s.admin.operation.update({ id: s.operation.id, soloNoMovementEnabled: false })
		const t = outing.startedAt.getTime() + MINUTE
		at(t)
		await report(s, outing.id, 'still')
		await evaluateSoloOutings(new Date(t + 30 * MINUTE))
		expect(await noMovementAlerts(outing.id)).toHaveLength(0)
	})

	it('belongs to the crew member of the Sortie only', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await expect(
			s.admin.soloOuting.reportMotion({
				id: outing.id,
				clientId: 'x',
				state: 'still',
				ageSeconds: 0,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
