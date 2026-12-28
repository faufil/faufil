import {
	alerts,
	and,
	assetPositions,
	db,
	eq,
	logEntries,
	operationMembers,
	pool,
	positions,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// The Alerte's foundation and the SOS.
async function setUp(role: 'MEMBER' | 'ACTEUR' = 'MEMBER') {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId,
		organizationId: org.id,
		role,
	})
	await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	return { adminCtx, admin, operation, asset, org, userId, ctx, crew: createCaller(ctx) }
}

async function journalOf(operationId: string, code: string) {
	return db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code as never)))
}

describe('alert.raiseSos', () => {
	it('ends the Pause, then records the next position', async () => {
		const { admin, crew, operation, asset, userId } = await setUp()
		const statuses = await admin.assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await crew.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		expect(alert).toMatchObject({ cause: 'sos', state: 'open', userId, assetId: asset.id })

		const assetsNow = await admin.asset.list({ operationId: operation.id })
		const statusNow = statuses.find(
			(s) => s.id === assetsNow.find((a) => a.id === asset.id)?.statusId,
		)
		expect(statusNow?.code).toBe('available')

		await crew.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(1)
		await waitFor(async () => {
			const [row] = await db
				.select()
				.from(assetPositions)
				.where(eq(assetPositions.assetId, asset.id))
			return row
		})
	})

	it('writes a level-5 system Journal entry and copies the last known position', async () => {
		const { crew, operation, asset, userId } = await setUp()
		const capturedAt = new Date()
		await crew.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt,
		})
		await waitFor(async () => {
			const [row] = await db
				.select()
				.from(assetPositions)
				.where(eq(assetPositions.assetId, asset.id))
			return row
		})

		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		expect(alert.lastLat).toBeCloseTo(48.85)
		expect(alert.lastLon).toBeCloseTo(2.35)
		expect(alert.lastCapturedAt).not.toBeNull()

		const entries = await journalOf(operation.id, 'ALERT_RAISED')
		expect(entries).toHaveLength(1)
		expect(entries[0]).toMatchObject({
			kind: 'system',
			level: '5',
			authorId: userId,
			targetType: 'asset',
			targetId: asset.id,
		})
		expect(entries[0]?.content).toContain('48.85000')
	})

	it('is idempotent per Moyen: no second Alerte, no second Journal entry', async () => {
		const { crew, operation, asset } = await setUp()
		const first = await crew.alert.raiseSos({ operationId: operation.id })
		const second = await crew.alert.raiseSos({ operationId: operation.id })
		expect(second.id).toBe(first.id)
		expect(await db.select().from(alerts).where(eq(alerts.assetId, asset.id))).toHaveLength(1)
		expect(await journalOf(operation.id, 'ALERT_RAISED')).toHaveLength(1)
	})

	it('holds a single Alerte under two simultaneous calls', async () => {
		const { crew, operation, asset } = await setUp()
		const [a, b] = await Promise.all([
			crew.alert.raiseSos({ operationId: operation.id }),
			crew.alert.raiseSos({ operationId: operation.id }),
		])
		expect(a.id).toBe(b.id)
		expect(await db.select().from(alerts).where(eq(alerts.assetId, asset.id))).toHaveLength(1)
	})

	it('is refused when sosEnabled is off, with an explicit message', async () => {
		const { admin, crew, operation } = await setUp()
		await admin.operation.update({ id: operation.id, sosEnabled: false })
		await expect(crew.alert.raiseSos({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
			message: expect.stringContaining('SOS is disabled'),
		})
		// The toggle change is journalised like the others. operation.update logs
		// fire-and-forget, so the entry can land after the call resolves: poll.
		const settings = await waitFor(async () => {
			const rows = await journalOf(operation.id, 'OPERATION_SETTINGS_CHANGED')
			return rows.some((e) => e.content.includes('Bouton SOS')) ? rows : undefined
		})
		expect(settings.some((e) => e.content.includes('Bouton SOS'))).toBe(true)
	})

	it('is refused to an Observateur and to a member of another Operation', async () => {
		const { admin, operation, org } = await setUp()
		const { userId: observerId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(
			createCaller(observerCtx).alert.raiseSos({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const other = await setUp()
		await expect(other.crew.alert.raiseSos({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		void admin
	})

	it('is refused on an Operation that is not active', async () => {
		const { admin, crew, operation } = await setUp()
		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		await expect(crew.alert.raiseSos({ operationId: operation.id })).rejects.toMatchObject({
			code: 'PRECONDITION_FAILED',
		})
	})
})

describe('alert.acknowledge and alert.lift', () => {
	it('acknowledge then lift each write their Journal entry, and the Moyen stays available', async () => {
		const { admin, crew, operation, asset } = await setUp()
		const statuses = await admin.assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await crew.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })
		const alert = await crew.alert.raiseSos({ operationId: operation.id })

		const acked = await admin.alert.acknowledge({ id: alert.id })
		expect(acked.state).toBe('acknowledged')
		expect(acked.acknowledgedBy).not.toBeNull()
		expect(await journalOf(operation.id, 'ALERT_ACKNOWLEDGED')).toHaveLength(1)

		const lifted = await admin.alert.lift({ id: alert.id })
		expect(lifted).toMatchObject({ state: 'closed', closeReason: 'lifted' })
		expect(lifted.closedBy).not.toBeNull()
		expect(await journalOf(operation.id, 'ALERT_CLOSED')).toHaveLength(1)

		const assetsNow = await admin.asset.list({ operationId: operation.id })
		const status = statuses.find((s) => s.id === assetsNow.find((a) => a.id === asset.id)?.statusId)
		expect(status?.code).toBe('available')
	})

	it('lets the crew member lift their own SOS but not acknowledge it', async () => {
		const { crew, operation } = await setUp()
		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		await expect(crew.alert.acknowledge({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		expect(await crew.alert.lift({ id: alert.id })).toMatchObject({ state: 'closed' })
	})

	it('refuses an Observateur and a member of another Operation', async () => {
		const { admin, crew, operation, org } = await setUp()
		const alert = await crew.alert.raiseSos({ operationId: operation.id })

		const { userId: observerId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		const observer = createCaller(observerCtx)
		await expect(observer.alert.acknowledge({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(observer.alert.lift({ id: alert.id })).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const other = await setUp()
		await expect(other.admin.alert.acknowledge({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(other.crew.alert.lift({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		// Still untouched.
		expect((await admin.alert.listForOperation({ operationId: operation.id }))[0]?.state).toBe(
			'open',
		)
	})
})

describe('alert.listForOperation and field.missionContext', () => {
	it('lists active Alertes before closed ones, PC roles only', async () => {
		const { admin, crew, operation, asset } = await setUp()
		const first = await crew.alert.raiseSos({ operationId: operation.id })
		await crew.alert.lift({ id: first.id })
		const second = await crew.alert.raiseSos({ operationId: operation.id })

		const list = await admin.alert.listForOperation({ operationId: operation.id })
		expect(list.map((a) => a.id)).toEqual([second.id, first.id])
		await expect(crew.alert.listForOperation({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		const context = await crew.field.missionContext({ operationId: operation.id })
		expect(context.activeAlerts).toEqual([
			expect.objectContaining({ id: second.id, cause: 'sos', state: 'open' }),
		])
		void asset
	})

	it('has no active Alerte in the mission context once lifted', async () => {
		const { crew, operation } = await setUp()
		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		await crew.alert.lift({ id: alert.id })
		const context = await crew.field.missionContext({ operationId: operation.id })
		expect(context.activeAlerts).toEqual([])
	})
})
