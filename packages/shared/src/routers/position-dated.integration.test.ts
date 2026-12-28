import { and, assetPositionHistory, assetPositions, db, eq, logEntries, pool } from '@faufil/db'
import { PAUSED_POSITION_REFUSED_MESSAGE } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { waitFor } from '../testing/router-harness'
import { minutesAgo, pauseMoyen, setUpSmsOperation, smsLink } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

// A manual position with the time it was read and its source.
async function currentOf(assetId: string) {
	const [row] = await db.select().from(assetPositions).where(eq(assetPositions.assetId, assetId))
	return row
}

async function placementEntries(operationId: string, count: number) {
	return waitFor(async () => {
		const rows = await db
			.select()
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, operationId), eq(logEntries.code, 'ASSET_POSITION_SET')),
			)
		return rows.length >= count ? rows : undefined
	})
}

describe('position.setManualPosition with a reading time and a source', () => {
	it('behaves as before without them', async () => {
		const { admin, operation, asset } = await setUpSmsOperation()
		const before = Date.now()
		const result = await admin.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 45,
			lon: 6,
		})
		expect(result).toEqual({ outcome: 'current' })
		const current = await currentOf(asset.id)
		expect(current).toMatchObject({ lat: 45, lon: 6, accuracy: null })
		expect(current?.lastCapturedAt.getTime()).toBeGreaterThanOrEqual(before - 1000)
		const [entry] = await placementEntries(operation.id, 1)
		expect(entry?.content).toBe(`${asset.name} placé à la main sur la carte.`)
	})

	it('moves the Moyen without a time even after a GPS reading ahead of the server clock', async () => {
		const { admin, operation, asset } = await setUpSmsOperation()
		// capturedAtSchema accepts a reading up to 5 min in the future.
		const ahead = new Date(Date.now() + 2 * 60_000)
		await db.insert(assetPositions).values({
			assetId: asset.id,
			operationId: operation.id,
			lat: 44,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: ahead,
		})
		const result = await admin.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 45,
			lon: 6,
		})
		expect(result).toEqual({ outcome: 'current' })
		expect(await currentOf(asset.id)).toMatchObject({ lat: 45, lon: 6, accuracy: null })
	})

	it('takes the time read from the wire as an ISO string', async () => {
		const { admin, operation, asset } = await setUpSmsOperation()
		const at = minutesAgo(10)
		await admin.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 45,
			lon: 6,
			capturedAt: at.toISOString() as unknown as Date,
			source: 'radio',
		})
		expect((await currentOf(asset.id))?.lastCapturedAt).toEqual(at)
		const [entry] = await placementEntries(operation.id, 1)
		expect(entry?.content).toMatch(/^.+ : position reçue par radio, relevée à \d{2}:\d{2}\.$/)
	})

	it('puts an older position in the history and the Journal without moving the Moyen', async () => {
		const { admin, operation, asset } = await setUpSmsOperation()
		const place = { operationId: operation.id, assetId: asset.id }
		const [recent, older] = [minutesAgo(5), minutesAgo(30)]
		await admin.position.setManualPosition({ ...place, lat: 45, lon: 6, capturedAt: recent })

		const result = await admin.position.setManualPosition({
			...place,
			lat: 44,
			lon: 5,
			capturedAt: older,
			source: 'sms',
		})
		expect(result).toEqual({ outcome: 'history' })
		expect(await currentOf(asset.id)).toMatchObject({
			lat: 45,
			lon: 6,
			lastCapturedAt: recent,
		})

		const trail = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, asset.id))
		expect(trail.map((row) => row.capturedAt)).toContainEqual(older)
		const entries = await placementEntries(operation.id, 2)
		expect(entries.map((row) => row.content)).toContainEqual(
			expect.stringMatching(
				/position reçue par SMS, relevée à .+, plus ancienne que sa position actuelle/,
			),
		)
	})

	it('refuses a time in the future', async () => {
		const { admin, operation, asset } = await setUpSmsOperation()
		await expect(
			admin.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 45,
				lon: 6,
				capturedAt: new Date(Date.now() + 10 * 60_000),
				source: 'sms',
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await currentOf(asset.id)).toBeUndefined()
	})

	it('refuses a position by SMS or radio for a Moyen in Pause, not the SOS link', async () => {
		const { admin, crew, operation, asset, userId } = await setUpSmsOperation()
		await pauseMoyen(admin, crew, operation.id)
		const place = { operationId: operation.id, assetId: asset.id, lat: 45, lon: 6 }

		for (const source of ['sms', 'radio'] as const) {
			await expect(admin.position.setManualPosition({ ...place, source })).rejects.toMatchObject({
				code: 'PRECONDITION_FAILED',
				message: PAUSED_POSITION_REFUSED_MESSAGE,
			})
		}
		expect(await currentOf(asset.id)).toBeUndefined()
		expect(await admin.position.setManualPosition({ ...place, source: 'map' })).toEqual({
			outcome: 'current',
		})

		const link = smsLink(operation.id, [
			{ userId, assetId: asset.id, at: minutesAgo(0), sosAttemptId: crypto.randomUUID() },
		])
		const confirmed = await admin.sms.confirmRecord({
			operationId: operation.id,
			link,
			recordIndex: 0,
		})
		expect(confirmed).toMatchObject({ status: 'accepted', alertId: expect.any(String) })
	})
})
