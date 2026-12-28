import { and, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sendAlertEmails } from './alert-email'
import { type BackgroundFailure, setBackgroundFailureReporter } from './background-task'
import { mqttClient } from './realtime'
import { evaluateSoloOutings } from './solo-outing-watch'
import { setUpSoloOuting, startOuting } from './testing/solo-outing-fixture'

// One Sortie's evaluation fails, chosen by its id; every other runs the real code.
const failing = vi.hoisted(() => ({ soloOutingId: null as string | null }))
vi.mock('./solo-outing-alerts', async (importOriginal) => {
	const original = await importOriginal<typeof import('./solo-outing-alerts')>()
	return {
		...original,
		openDoubtAlert: (...args: Parameters<typeof original.openDoubtAlert>) => {
			if (args[0].id === failing.soloOutingId) {
				return Promise.reject(new Error('evaluation down'))
			}
			return original.openDoubtAlert(...args)
		},
	}
})

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60_000

// The three background failures the issue names reach the reporter, once each.
let reports: Array<BackgroundFailure>
beforeEach(() => {
	reports = []
	setBackgroundFailureReporter((failure) => reports.push(failure))
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	setBackgroundFailureReporter(null)
	failing.soloOutingId = null
	vi.restoreAllMocks()
})

function reportsOf(label: string) {
	return reports.filter((report) => report.label === label)
}

describe('background failures reach the reporter', () => {
	it('a failed Sortie evaluation is reported once, and the other Sorties are still evaluated', async () => {
		const broken = await setUpSoloOuting()
		const healthy = await setUpSoloOuting()
		const brokenOuting = await startOuting(broken)
		const healthyOuting = await startOuting(healthy)
		failing.soloOutingId = brokenOuting.id

		// Past every deadline of both Sorties.
		const later = new Date(
			Math.max(brokenOuting.startedAt.getTime(), healthyOuting.startedAt.getTime()) + 300 * MINUTE,
		)
		await evaluateSoloOutings(later)

		expect(reportsOf('solo-outing.evaluate')).toEqual([
			expect.objectContaining({ ids: { soloOutingId: brokenOuting.id } }),
		])
		const healthyAlerts = await db
			.select()
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, healthy.operation.id), eq(logEntries.code, 'ALERT_RAISED')),
			)
		expect(healthyAlerts.length).toBeGreaterThan(0)
	})

	it('a failed Alerte e-mail is reported once, however many recipients', async () => {
		const s = await setUpSoloOuting()
		await s.crew.alert.raiseSos({ operationId: s.operation.id })
		const [row] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, s.operation.id), eq(logEntries.code, 'ALERT_RAISED')))
		if (!row) throw new Error('no ALERT_RAISED entry')
		const entry = {
			id: row.id,
			operationId: row.operationId,
			authorId: row.authorId,
			code: 'ALERT_RAISED' as const,
			level: row.level ?? '3',
			targetType: row.targetType,
			targetId: row.targetId,
		}
		const smtpDown = () => Promise.reject(new Error('smtp down'))
		await sendAlertEmails(entry, [s.userId, s.userId], smtpDown, { wait: async () => {} })

		expect(reportsOf('alert.email-send')).toEqual([
			expect.objectContaining({ ids: { operationId: s.operation.id } }),
		])
	})

	it('a failed position computation is reported once', async () => {
		const operationId = crypto.randomUUID()
		// Not a UUID: the contributors query fails in Postgres.
		mqttClient.emit(
			'message',
			`navis/operations/${operationId}/positions/x`,
			Buffer.from(JSON.stringify({ assetId: 'not-a-uuid', readings: [] })),
			// biome-ignore lint/suspicious/noExplicitAny: the packet is not read by the handler.
			{} as any,
		)

		await vi.waitFor(() => expect(reportsOf('asset.recompute-position')).toHaveLength(1))
		expect(reportsOf('asset.recompute-position')[0]?.ids).toEqual({
			assetId: 'not-a-uuid',
			operationId,
		})
	})
})
