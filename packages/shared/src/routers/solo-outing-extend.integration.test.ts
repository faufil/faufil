import { and, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { dueAfterExtension } from '../solo-outing-extend'
import { setUpSoloOuting, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60_000

// « Prolonger » une Sortie en solo.
describe('soloOuting.extend', () => {
	it('moves the planned end, keeps the Check-in deadline, journals it, and counts a replay once', async () => {
		const s = await setUpSoloOuting()
		const started = await startOuting(s, 240)
		const input = {
			id: started.id,
			// As the phone sends it: an ISO string through the outbox.
			fromPlannedEndAt: started.plannedEndAt.toISOString() as unknown as Date,
			durationMinutes: 60,
		}

		const extended = await s.crew.soloOuting.extend(input)
		expect(extended.plannedEndAt.getTime()).toBe(started.plannedEndAt.getTime() + 60 * MINUTE)
		// The next normal Check-in comes first: unchanged.
		expect(extended.nextCheckInDueAt).toEqual(started.nextCheckInDueAt)
		expect(extended.lastCheckInAt).toBeNull()

		const replay = await s.crew.soloOuting.extend(input)
		expect(replay.plannedEndAt).toEqual(extended.plannedEndAt)

		const entries = await db
			.select({ content: logEntries.content })
			.from(logEntries)
			.where(
				and(
					eq(logEntries.operationId, s.operation.id),
					eq(logEntries.code, 'SOLO_OUTING_EXTENDED'),
				),
			)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.content).toContain('prolongée de 60 min')
	})

	it('moves the deadline capped by the old end to the next normal Check-in', async () => {
		const s = await setUpSoloOuting()
		// 30 min planned, Check-in every 60 min: the end is the first deadline.
		const started = await startOuting(s, 30)
		expect(started.nextCheckInDueAt).toEqual(started.plannedEndAt)

		const extended = await s.crew.soloOuting.extend({
			id: started.id,
			fromPlannedEndAt: started.plannedEndAt,
			durationMinutes: 120,
		})
		expect(extended.nextCheckInDueAt.getTime()).toBe(
			started.startedAt.getTime() + started.checkInIntervalMinutes * MINUTE,
		)
	})

	it('lets an Admin extend, and refuses an end seen before another extension', async () => {
		const s = await setUpSoloOuting()
		const started = await startOuting(s, 60)
		await s.admin.soloOuting.extend({
			id: started.id,
			fromPlannedEndAt: started.plannedEndAt,
			durationMinutes: 30,
		})
		await expect(
			s.crew.soloOuting.extend({
				id: started.id,
				fromPlannedEndAt: started.plannedEndAt,
				durationMinutes: 60,
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
	})

	it('does not extend an ended Sortie', async () => {
		const s = await setUpSoloOuting()
		const started = await startOuting(s, 60)
		await s.crew.soloOuting.end({ id: started.id })
		await expect(
			s.crew.soloOuting.extend({
				id: started.id,
				fromPlannedEndAt: started.plannedEndAt,
				durationMinutes: 60,
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
	})
})

describe('dueAfterExtension', () => {
	const startedAt = new Date('2026-12-27T10:00:00Z')
	const at = (minutes: number) => new Date(startedAt.getTime() + minutes * MINUTE)
	const outing = (nextCheckInDueAt: Date, lastCheckInAt: Date | null = null) => ({
		startedAt,
		lastCheckInAt,
		checkInIntervalMinutes: 60,
		nextCheckInDueAt,
	})

	it('caps the next normal Check-in by the new end', () => {
		expect(dueAfterExtension(outing(at(20)), at(50))).toEqual(at(50))
		expect(dueAfterExtension(outing(at(20)), at(90))).toEqual(at(60))
	})

	it('counts from the last Check-in, and never moves a deadline already set further', () => {
		expect(dueAfterExtension(outing(at(40), at(30)), at(200))).toEqual(at(90))
		expect(dueAfterExtension(outing(at(120), at(30)), at(200))).toEqual(at(120))
	})
})
