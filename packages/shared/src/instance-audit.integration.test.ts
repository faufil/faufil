import { db, eq, instanceAuditLog, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { logInstanceAuditEvent } from './instance-audit'

// Proves the call origin survives the real insert/read round-trip
// (beyond the pure builder). `actorUserId` carries no foreign key (see the
// `instance_audit_log` table comment), so these write directly with a random,
// per-test id — no user signup needed, and parallel runs never collide.
afterAll(async () => {
	await pool.end()
})

function originOf(row: { metadata: unknown }): unknown {
	return (row.metadata as { origin?: unknown } | null)?.origin
}

describe('logInstanceAuditEvent — call origin persisted in metadata', () => {
	it('makes an mcp-origin entry distinguishable from a web-origin one', async () => {
		const actorUserId = `audit-origin-${crypto.randomUUID()}`
		await logInstanceAuditEvent({
			actorUserId,
			action: 'tracker.rawFrames.viewed',
			targetType: 'tracker',
			targetId: 't1',
			description: 'agent read',
			origin: 'mcp',
		})
		await logInstanceAuditEvent({
			actorUserId,
			action: 'tracker.rawFrames.viewed',
			targetType: 'tracker',
			targetId: 't1',
			description: 'human read',
			origin: 'web',
		})

		const rows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, actorUserId))
		expect(rows).toHaveLength(2)
		expect(rows.map(originOf).sort()).toEqual(['mcp', 'web'])
		// The append-only sink kept both — no update/delete collapsed them into one.
	})

	it('stamps a safe non-mcp default when a caller writes without an origin', async () => {
		const actorUserId = `audit-origin-default-${crypto.randomUUID()}`
		await logInstanceAuditEvent({ actorUserId, action: 'a', description: 'no origin given' })
		const [row] = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, actorUserId))
		expect(originOf(row)).toBe('web')
		expect(originOf(row)).not.toBe('mcp')
	})
})
