import { and, assetPositions, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { waitFor } from '../testing/router-harness'
import { setUpSmsOperation } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

afterEach(() => {
	vi.useRealTimers()
})

// The clock is fixed: the Journal adds the day when the reading falls on another
// day than the entry, so a reading 10 minutes back changes text around midnight.
async function placeByRadioAt(now: string, at: string) {
	const { admin, operation, asset } = await setUpSmsOperation()
	vi.useFakeTimers({ toFake: ['Date'] })
	vi.setSystemTime(new Date(now))
	await admin.position.setManualPosition({
		operationId: operation.id,
		assetId: asset.id,
		lat: 45,
		lon: 6,
		capturedAt: at as unknown as Date,
		source: 'radio',
	})
	vi.useRealTimers()
	const [entry] = await waitFor(async () => {
		const rows = await db
			.select()
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ASSET_POSITION_SET')),
			)
		return rows.length >= 1 ? rows : undefined
	})
	const [current] = await db
		.select()
		.from(assetPositions)
		.where(eq(assetPositions.assetId, asset.id))
	return { current, entry, asset }
}

describe('position.setManualPosition: reading time in the Journal', () => {
	it('takes the time read from the wire as an ISO string', async () => {
		const at = '2026-12-22T11:08:00.000Z' // 12:08 in Paris
		const { current, entry, asset } = await placeByRadioAt('2026-12-22T11:18:00.000Z', at)
		expect(current?.lastCapturedAt).toEqual(new Date(at))
		expect(entry?.content).toBe(`${asset.name} : position reçue par radio, relevée à 12:08.`)
	})

	it('writes the day of a reading taken the day before', async () => {
		const { entry, asset } = await placeByRadioAt(
			'2026-12-22T23:03:00.000Z', // 00:03 in Paris, 23 December
			'2026-12-22T22:53:00.000Z', // 23:53 in Paris, 22 December
		)
		expect(entry?.content).toBe(
			`${asset.name} : position reçue par radio, relevée à 22/12/2026 à 23:53.`,
		)
	})
})
