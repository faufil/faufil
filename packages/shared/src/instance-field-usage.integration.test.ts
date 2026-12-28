import {
	alerts,
	db,
	deviceDebugLogs,
	eq,
	inArray,
	instanceManagers,
	operations,
	pool,
	soloOutings,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { fieldUsageQueries, getFieldUsage } from './instance-field-usage'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

const DAY_MS = 24 * 60 * 60 * 1000
const insertedUserIds: string[] = []

afterAll(async () => {
	if (insertedUserIds.length > 0) {
		await db.delete(deviceDebugLogs).where(inArray(deviceDebugLogs.userId, insertedUserIds))
	}
	await pool.end()
})

// Each test reads at its own `now`, years ahead, so the 30-day window holds only the
// rows it inserts: the other files of this process never write that far.
let nextYear = 2300
function farFutureNow(): Date {
	nextYear += 1
	return new Date(Date.UTC(nextYear, 0, 15, 12))
}

async function upload(
	userId: string,
	platform: 'android' | 'ios',
	appVersion: string,
	createdAt: Date,
) {
	insertedUserIds.push(userId)
	await db.insert(deviceDebugLogs).values({
		id: generateId(),
		userId,
		userLabel: 'Équipier test',
		platform,
		osVersion: '15',
		appVersion,
		fromSeq: 1,
		toSeq: 2,
		log: '[]',
		createdAt,
	})
}

describe('getFieldUsage', () => {
	it('counts a person with three uploads once, under their latest version', async () => {
		const now = farFutureNow()
		await upload('usage-a', 'android', '1.0.0', new Date(now.getTime() - 20 * DAY_MS))
		await upload('usage-a', 'android', '1.1.0', new Date(now.getTime() - 10 * DAY_MS))
		await upload('usage-a', 'android', '1.2.0', new Date(now.getTime() - 1 * DAY_MS))

		const usage = await getFieldUsage(now)

		expect(usage.people).toEqual({ last30Days: 1, last7Days: 1 })
		expect(usage.versions).toEqual([{ platform: 'android', appVersion: '1.2.0', people: 1 }])
	})

	it('counts a person on Android and iPhone once, listed under both platforms', async () => {
		const now = farFutureNow()
		await upload('usage-b', 'android', '2.0.0', new Date(now.getTime() - 2 * DAY_MS))
		await upload('usage-b', 'ios', '2.0.1', new Date(now.getTime() - 9 * DAY_MS))

		const usage = await getFieldUsage(now)

		expect(usage.people).toEqual({ last30Days: 1, last7Days: 1 })
		expect(usage.versions).toEqual([
			{ platform: 'android', appVersion: '2.0.0', people: 1 },
			{ platform: 'ios', appVersion: '2.0.1', people: 1 },
		])
	})

	it('leaves out an upload older than 30 days, and one in the future', async () => {
		const now = farFutureNow()
		await upload('usage-c', 'android', '0.9.0', new Date(now.getTime() - 31 * DAY_MS))
		await upload('usage-d', 'ios', '3.0.0', new Date(now.getTime() - 8 * DAY_MS))
		await upload('usage-e', 'ios', '9.9.9', new Date(now.getTime() + DAY_MS))

		const usage = await getFieldUsage(now)

		expect(usage.people).toEqual({ last30Days: 1, last7Days: 0 })
		expect(usage.versions).toEqual([{ platform: 'ios', appVersion: '3.0.0', people: 1 }])
	})

	it('never reads the log column', () => {
		const now = new Date()
		for (const query of Object.values(fieldUsageQueries(now))) {
			expect(query.toSQL().sql).not.toMatch(/"log"/)
		}
	})

	it('returns zeros when nothing happened in the window', async () => {
		const usage = await getFieldUsage(farFutureNow())

		expect(usage.people).toEqual({ last30Days: 0, last7Days: 0 })
		expect(usage.versions).toEqual([])
		expect(usage.soloOutings).toEqual({ real: 0, training: 0 })
		expect(usage.alerts.every((row) => row.real === 0 && row.training === 0)).toBe(true)
		expect(usage.alerts.map((row) => row.cause)).toContain('sos')
	})

	it('counts solo outings and alerts by cause, training Operations apart', async () => {
		const now = farFutureNow()
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const real = await createOperationWithAssetAs(ctx, org.id)
		const training = await createOperationWithAssetAs(ctx, org.id)
		await db
			.update(operations)
			.set({ type: 'TRAINING' })
			.where(eq(operations.id, training.operation.id))

		const recent = new Date(now.getTime() - 3 * DAY_MS)
		const old = new Date(now.getTime() - 40 * DAY_MS)
		const outing = (operationId: string, assetId: string, startedAt: Date) => ({
			id: generateId(),
			operationId,
			assetId,
			userId,
			startedAt,
			plannedEndAt: startedAt,
			checkInIntervalMinutes: 30,
			graceMinutes: 5,
			signalLostMinutes: 15,
			nextCheckInDueAt: startedAt,
			endedAt: startedAt,
		})
		await db
			.insert(soloOutings)
			.values([
				outing(real.operation.id, real.asset.id, recent),
				outing(real.operation.id, real.asset.id, old),
				outing(training.operation.id, training.asset.id, recent),
			])

		const alert = (
			operationId: string,
			assetId: string,
			cause: 'sos' | 'signal_lost',
			openedAt: Date,
		) => ({
			id: generateId(),
			operationId,
			assetId,
			userId,
			cause,
			state: 'closed' as const,
			openedAt,
			closedAt: openedAt,
		})
		await db
			.insert(alerts)
			.values([
				alert(real.operation.id, real.asset.id, 'sos', recent),
				alert(real.operation.id, real.asset.id, 'signal_lost', recent),
				alert(real.operation.id, real.asset.id, 'signal_lost', recent),
				alert(real.operation.id, real.asset.id, 'sos', old),
				alert(training.operation.id, training.asset.id, 'sos', recent),
			])

		const usage = await getFieldUsage(now)

		expect(usage.soloOutings).toEqual({ real: 1, training: 1 })
		expect(usage.alerts.find((row) => row.cause === 'sos')).toEqual({
			cause: 'sos',
			real: 1,
			training: 1,
		})
		expect(usage.alerts.find((row) => row.cause === 'signal_lost')).toEqual({
			cause: 'signal_lost',
			real: 2,
			training: 0,
		})
		expect(usage.alerts.find((row) => row.cause === 'check_in_missed')).toEqual({
			cause: 'check_in_missed',
			real: 0,
			training: 0,
		})
	})

	it('refuses an account that is not an Instance Manager', async () => {
		const { ctx } = await signUpAndAuthenticate()
		await expect(createCaller(ctx).instanceAdmin.getFieldUsage()).rejects.toThrow(/FORBIDDEN/)
	})

	it('answers an Instance Manager', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		const usage = await createCaller(ctx).instanceAdmin.getFieldUsage()
		expect(usage.people.last30Days).toBeGreaterThanOrEqual(0)
	})
})
