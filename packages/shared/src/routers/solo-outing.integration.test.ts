import {
	alerts,
	and,
	assetPositions,
	db,
	eq,
	logEntries,
	pool,
	positions,
	soloOutingCheckIns,
	soloOutings,
} from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { evaluateSoloOutings } from '../solo-outing-watch'
import {
	type SoloOutingSetUp,
	setUpSoloOuting as setUp,
	startOuting,
} from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

afterEach(() => {
	vi.useRealTimers()
})

const MINUTE = 60_000

// The Sortie en solo: the server holds the deadline. The evaluation
// takes the clock as an argument, so the scenarios below run on a simulated one.
async function alertsOf(soloOutingId: string) {
	return db.select().from(alerts).where(eq(alerts.soloOutingId, soloOutingId))
}

async function seedReading(
	s: SoloOutingSetUp,
	capturedAt: Date,
	batteryLevel: number | null = null,
) {
	await db.insert(positions).values({
		id: crypto.randomUUID(),
		operationId: s.operation.id,
		userId: s.userId,
		assetId: s.asset.id,
		lat: 48.85,
		lon: 2.35,
		accuracy: 10,
		capturedAt,
		batteryLevel,
	})
	await db
		.insert(assetPositions)
		.values({
			assetId: s.asset.id,
			operationId: s.operation.id,
			lat: 48.85,
			lon: 2.35,
			lastCapturedAt: capturedAt,
		})
		.onConflictDoUpdate({
			target: assetPositions.assetId,
			set: { lastCapturedAt: capturedAt },
		})
}

async function journalCodes(operationId: string) {
	const rows = await db
		.select({ code: logEntries.code })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId)))
	return rows.map((row) => row.code)
}

describe('soloOuting.start', () => {
	it('refuses when the Operation has not enabled the Sortie en solo', async () => {
		const s = await setUp({ enabled: false })
		await expect(startOuting(s)).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('copies the Operation defaults, journals the start, and is idempotent', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		expect(outing).toMatchObject({
			assetId: s.asset.id,
			userId: s.userId,
			checkInIntervalMinutes: 60,
			graceMinutes: 5,
			signalLostMinutes: 30,
			endedAt: null,
		})
		expect(outing.nextCheckInDueAt.getTime() - outing.startedAt.getTime()).toBe(60 * MINUTE)
		expect(await startOuting(s)).toMatchObject({ id: outing.id })
		expect(await journalCodes(s.operation.id)).toContain('SOLO_OUTING_STARTED')

		const active = await s.admin.soloOuting.listActive({ operationId: s.operation.id })
		expect(active.map((row) => row.id)).toEqual([outing.id])
	})

	it('lets an Admin start it for a Moyen, and caps the first deadline at the planned end', async () => {
		const s = await setUp()
		const outing = await s.admin.soloOuting.start({
			operationId: s.operation.id,
			assetId: s.asset.id,
			plannedDurationMinutes: 30,
		})
		expect(outing.userId).toBe(s.userId)
		expect(outing.nextCheckInDueAt).toEqual(outing.plannedEndAt)
	})
})

describe('server-held deadlines', () => {
	it('raises one check_in_missed Alerte at interval + grace, and only one', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const start = outing.startedAt.getTime()
		await seedReading(s, new Date(start + 64 * MINUTE))

		await evaluateSoloOutings(new Date(start + 64 * MINUTE))
		expect((await alertsOf(outing.id)).filter((a) => a.cause === 'check_in_missed')).toHaveLength(0)

		await evaluateSoloOutings(new Date(start + 65 * MINUTE))
		await evaluateSoloOutings(new Date(start + 66 * MINUTE))
		const missed = (await alertsOf(outing.id)).filter((a) => a.cause === 'check_in_missed')
		expect(missed).toHaveLength(1)
		expect(missed[0]).toMatchObject({ state: 'open', userId: s.userId, assetId: s.asset.id })
		expect(await journalCodes(s.operation.id)).toContain('ALERT_RAISED')
	})

	it('closes it with news_received on a late Check-in, and counts a replay once', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const start = outing.startedAt.getTime()
		await seedReading(s, new Date(start + 69 * MINUTE))
		await evaluateSoloOutings(new Date(start + 65 * MINUTE))

		// The phone answered at 58 minutes, offline; the answer reaches the server at 70.
		vi.useFakeTimers({ toFake: ['Date'] })
		vi.setSystemTime(new Date(start + 70 * MINUTE))
		const input = {
			id: outing.id,
			clientId: 'check-in-1',
			capturedAt: new Date(start + 58 * MINUTE).toISOString() as unknown as Date,
		}
		const first = await s.crew.soloOuting.checkIn(input)
		vi.setSystemTime(new Date(start + 75 * MINUTE))
		const replay = await s.crew.soloOuting.checkIn(input)
		vi.useRealTimers()

		expect(first.nextCheckInDueAt.getTime()).toBe(start + 130 * MINUTE)
		expect(replay.nextCheckInDueAt).toEqual(first.nextCheckInDueAt)
		const missed = (await alertsOf(outing.id)).filter((a) => a.cause === 'check_in_missed')
		expect(missed).toHaveLength(1)
		expect(missed[0]).toMatchObject({
			state: 'closed',
			closeReason: 'news_received',
			closedBy: null,
		})
		const counted = await db
			.select()
			.from(soloOutingCheckIns)
			.where(eq(soloOutingCheckIns.soloOutingId, outing.id))
		expect(counted).toHaveLength(1)
		expect(
			(await journalCodes(s.operation.id)).filter((code) => code === 'CHECK_IN_RECEIVED'),
		).toHaveLength(1)
	})

	it('raises nothing during an announced absence of network', async () => {
		const s = await setUp()
		const outing = await startOuting(s, 600)
		const announced = await s.crew.soloOuting.announceNoNetwork({
			id: outing.id,
			durationMinutes: 120,
		})
		const start = outing.startedAt.getTime()
		const until = announced.noNetworkUntil?.getTime() ?? 0
		expect(until).toBeGreaterThan(start + 119 * MINUTE)

		await evaluateSoloOutings(new Date(start + 90 * MINUTE))
		await evaluateSoloOutings(new Date(until - MINUTE))
		expect(await alertsOf(outing.id)).toHaveLength(0)
		expect(await journalCodes(s.operation.id)).toContain('NO_NETWORK_ANNOUNCED')
	})

	it('suspends the signal loss during a Pause, but not the Check-in', async () => {
		const s = await setUp()
		const statuses = await s.admin.assetStatus.list({ operationId: s.operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		const outing = await startOuting(s)
		await s.crew.asset.setMyStatus({ operationId: s.operation.id, statusId: unavailable.id })

		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + 65 * MINUTE))
		const causes = (await alertsOf(outing.id)).map((a) => a.cause)
		expect(causes).toEqual(['check_in_missed'])
	})

	it('raises signal_lost on a stale position, and closes it when a fresh one arrives', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const start = outing.startedAt.getTime()
		await s.crew.soloOuting.checkIn({ id: outing.id, clientId: 'c0' })

		await evaluateSoloOutings(new Date(start + 31 * MINUTE))
		const lost = (await alertsOf(outing.id)).filter((a) => a.cause === 'signal_lost')
		expect(lost).toHaveLength(1)

		await seedReading(s, new Date(start + 40 * MINUTE))
		await evaluateSoloOutings(new Date(start + 41 * MINUTE))
		const after = (await alertsOf(outing.id)).filter((a) => a.cause === 'signal_lost')
		expect(after).toMatchObject([{ state: 'closed', closeReason: 'news_received' }])
	})
})

describe('Alertes levées à la main', () => {
	it('does not reopen a lifted check_in_missed while the same silence lasts', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const start = outing.startedAt.getTime()
		await seedReading(s, new Date(start + 66 * MINUTE))
		await evaluateSoloOutings(new Date(start + 65 * MINUTE))
		const [alert] = (await alertsOf(outing.id)).filter((a) => a.cause === 'check_in_missed')
		if (!alert) throw new Error('no alert raised')

		await s.admin.alert.lift({ id: alert.id })
		await evaluateSoloOutings(new Date(start + 66 * MINUTE))
		await evaluateSoloOutings(new Date(start + 67 * MINUTE))
		const missed = (await alertsOf(outing.id)).filter((a) => a.cause === 'check_in_missed')
		expect(missed).toMatchObject([{ state: 'closed', closeReason: 'lifted' }])
	})
})

describe('battery_low', () => {
	it('ignores a reading older than the Sortie', async () => {
		const s = await setUp()
		await seedReading(s, new Date(Date.now() - 60 * MINUTE), 5)
		const outing = await startOuting(s)
		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + MINUTE))
		expect((await alertsOf(outing.id)).filter((a) => a.cause === 'battery_low')).toHaveLength(0)
	})

	it('raises once under the threshold and closes after a recharge', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const start = outing.startedAt.getTime()
		const reading = (minutes: number, level: number) =>
			seedReading(s, new Date(start + minutes * MINUTE), level)
		const batteryAlerts = async () =>
			(await alertsOf(outing.id)).filter((a) => a.cause === 'battery_low')

		await reading(1, 19)
		await evaluateSoloOutings(new Date(start + 2 * MINUTE))
		expect(await batteryAlerts()).toHaveLength(1)

		await reading(3, 18)
		await evaluateSoloOutings(new Date(start + 4 * MINUTE))
		expect(await batteryAlerts()).toHaveLength(1)

		await reading(5, 26)
		await evaluateSoloOutings(new Date(start + 6 * MINUTE))
		expect(await batteryAlerts()).toMatchObject([{ state: 'closed', closeReason: 'recharged' }])
	})
})

describe('soloOuting.end', () => {
	it('closes the open doubt Alertes with outing_ended, and ends idempotently', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await seedReading(s, new Date(outing.startedAt.getTime() + 64 * MINUTE))
		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + 65 * MINUTE))
		expect((await alertsOf(outing.id)).some((a) => a.state === 'open')).toBe(true)

		const ended = await s.crew.soloOuting.end({ id: outing.id })
		expect(ended.endedAt).not.toBeNull()
		expect((await alertsOf(outing.id)).every((a) => a.closeReason === 'outing_ended')).toBe(true)

		expect(await s.crew.soloOuting.end({ id: outing.id })).toMatchObject({ id: outing.id })
		const [row] = await db.select().from(soloOutings).where(eq(soloOutings.id, outing.id))
		expect(row?.endedBy).toBe(s.userId)
		expect(await journalCodes(s.operation.id)).toContain('SOLO_OUTING_ENDED')

		// An ended Sortie is no longer evaluated.
		const before = (await alertsOf(outing.id)).length
		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + 600 * MINUTE))
		expect(await alertsOf(outing.id)).toHaveLength(before)
	})

	it('shows the active Sortie in the mission context of the crew member only', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		const context = await s.crew.field.missionContext({ operationId: s.operation.id })
		expect(context.soloOuting).toMatchObject({ id: outing.id })
		const adminContext = await s.admin.field.missionContext({ operationId: s.operation.id })
		expect(adminContext.soloOuting).toBeNull()
	})
})
