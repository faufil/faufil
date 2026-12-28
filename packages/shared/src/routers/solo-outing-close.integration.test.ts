import { alerts, and, db, eq, isNull, logEntries, operations, pool, soloOutings } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { sweepOperationsPastPlannedEnd } from '../operation-planned-end'
import { evaluateSoloOutings } from '../solo-outing-watch'
import { setUpSoloOuting as setUp, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60_000

async function activeOutings(operationId: string) {
	return db
		.select()
		.from(soloOutings)
		.where(and(eq(soloOutings.operationId, operationId), isNull(soloOutings.endedAt)))
}

async function endedJournal(operationId: string) {
	const rows = await db
		.select({ content: logEntries.content })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, 'SOLO_OUTING_ENDED')))
	return rows.map((row) => row.content)
}

// A Sortie en solo does not outlive its Operation: the watch loop only
// looks at active Operations, so a Sortie left running would follow nobody.
describe('closing an Operation with a Sortie en solo running', () => {
	it('names the running Sortie and the open SOS before the closure', async () => {
		const s = await setUp()
		await startOuting(s)
		await s.crew.alert.raiseSos({ operationId: s.operation.id })

		const warnings = await s.admin.operation.closeWarnings({ id: s.operation.id })
		expect(warnings.soloOutings.map((row) => row.assetName)).toEqual([s.asset.name])
		expect(warnings.alerts).toEqual([
			expect.objectContaining({ assetName: s.asset.name, cause: 'sos' }),
		])
		await expect(s.crew.operation.closeWarnings({ id: s.operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('ends the Sortie, closes its doubt Alertes, keeps the SOS, journals it', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await evaluateSoloOutings(new Date(outing.startedAt.getTime() + 66 * MINUTE))
		await s.crew.alert.raiseSos({ operationId: s.operation.id })

		await s.admin.operation.update({ id: s.operation.id, status: 'CLOSED' })

		expect(await activeOutings(s.operation.id)).toEqual([])
		const rows = await db.select().from(alerts).where(eq(alerts.operationId, s.operation.id))
		expect(rows.find((row) => row.cause === 'check_in_missed')).toMatchObject({
			state: 'closed',
			closeReason: 'outing_ended',
		})
		expect(rows.find((row) => row.cause === 'sos')?.state).not.toBe('closed')
		await expect
			.poll(() => endedJournal(s.operation.id))
			.toEqual([expect.stringContaining("terminée : l'Opération est clôturée.")])
	})

	it('does not restart the old Sortie when the Operation is reopened', async () => {
		const s = await setUp()
		const outing = await startOuting(s)
		await s.admin.operation.update({ id: s.operation.id, status: 'CLOSED' })
		await s.admin.operation.update({ id: s.operation.id, status: 'ACTIVE' })

		expect(await activeOutings(s.operation.id)).toEqual([])
		const context = await s.crew.field.missionContext({ operationId: s.operation.id })
		expect(context.soloOuting).toBeNull()
		const [row] = await db.select().from(soloOutings).where(eq(soloOutings.id, outing.id))
		expect(row?.endedAt).not.toBeNull()
	})

	it('ends the Sortie at the automatic closure too', async () => {
		const s = await setUp()
		await startOuting(s)
		const past = new Date(Date.now() - MINUTE)
		await db.update(operations).set({ plannedEndAt: past }).where(eq(operations.id, s.operation.id))

		await sweepOperationsPastPlannedEnd(new Date())

		expect(await activeOutings(s.operation.id)).toEqual([])
		await expect.poll(() => endedJournal(s.operation.id)).toHaveLength(1)
	})
})
