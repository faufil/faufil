import { and, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { setUpSoloOuting, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

afterEach(() => {
	vi.useRealTimers()
})

describe('soloOuting.start, Journal entry', () => {
	it('writes the planned end in Paris time', async () => {
		const s = await setUpSoloOuting()
		vi.useFakeTimers({ toFake: ['Date'] })
		vi.setSystemTime(new Date('2026-12-22T17:18:00.109Z')) // 18:18 in Paris
		await startOuting(s, 60)
		vi.useRealTimers()
		const [entry] = await db
			.select({ description: logEntries.content })
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, s.operation.id), eq(logEntries.code, 'SOLO_OUTING_STARTED')),
			)
		expect(entry?.description).toContain('fin prévue 19:18,')
	})
})
