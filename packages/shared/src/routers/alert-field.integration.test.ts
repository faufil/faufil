import { and, db, eq, logEntries, operationMembers, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { ALERT_ESCALATION_DELAY_MS, escalateDueAlerts } from '../alert-escalation'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// What the App Terrain's Alerte screen reads: the list, one Alerte, and the Alerte
// a push's Journal entry speaks of. A Responsable d'alerte holds no Assignment.
async function setUp() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	async function addMember(role: 'MEMBER' | 'OBSERVER') {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		return { userId, ctx, caller: createCaller(ctx) }
	}

	const crew = await addMember('MEMBER')
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crew.userId,
		assetId: asset.id,
	})
	const responder = await addMember('MEMBER')
	await admin.operation.setAlertResponders({
		operationId: operation.id,
		userIds: [responder.userId],
	})
	const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })
	return { admin, operation, asset, crew, responder, addMember, alert }
}

describe('alert.listForResponder', () => {
	it('lists the Alertes for a Responsable without Assignment and for an Admin, with names', async () => {
		const { admin, operation, responder, alert, asset } = await setUp()

		const seen = await responder.caller.alert.listForResponder({ operationId: operation.id })
		expect(seen.canRespond).toBe(true)
		expect(seen.alerts.map((a) => a.id)).toEqual([alert.id])
		expect(seen.alerts[0]).toMatchObject({ assetName: asset.name, state: 'open' })
		expect(seen.alerts[0]?.userName).toBeTruthy()

		const adminSeen = await admin.alert.listForResponder({ operationId: operation.id })
		expect(adminSeen.canRespond).toBe(true)
		expect(adminSeen.alerts).toHaveLength(1)
	})

	it('answers an empty list, not an error, to a crew member and an Observateur', async () => {
		const { operation, crew, addMember } = await setUp()
		const observer = await addMember('OBSERVER')
		for (const caller of [crew.caller, observer.caller]) {
			expect(await caller.alert.listForResponder({ operationId: operation.id })).toEqual({
				canRespond: false,
				alerts: [],
			})
		}
	})

	it('shows who took it in charge, then keeps it once closed', async () => {
		const { responder, operation, alert, admin } = await setUp()
		await responder.caller.alert.acknowledge({ id: alert.id })
		const taken = (await responder.caller.alert.listForResponder({ operationId: operation.id }))
			.alerts[0]
		expect(taken).toMatchObject({ state: 'acknowledged', acknowledgedBy: responder.userId })
		expect(taken?.acknowledgedByName).toBeTruthy()

		await admin.alert.lift({ id: alert.id })
		const lifted = (await responder.caller.alert.listForResponder({ operationId: operation.id }))
			.alerts[0]
		expect(lifted).toMatchObject({ state: 'closed', closeReason: 'lifted' })
	})
})

describe('realtime.subscribeField', () => {
	it('hands a Responsable the Alertes of a crew member, without an Assignment of their own', async () => {
		const { operation, responder, crew, alert } = await setUp()
		const subscription = await createCaller(responder.ctx).realtime.subscribeField({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const next = nextEventOfType(iterator, 'alert.changed')

		await crew.caller.alert.lift({ id: alert.id })

		expect((await next).alert).toMatchObject({ id: alert.id, state: 'closed' })
		await iterator.return?.()
	})
})

describe('alert.get', () => {
	it('is readable by a Responsable and refused to a crew member', async () => {
		const { responder, crew, alert } = await setUp()
		expect((await responder.caller.alert.get({ id: alert.id })).id).toBe(alert.id)
		await expect(crew.caller.alert.get({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('alert.forLogEntry', () => {
	it("resolves a push's Journal entry to its Alerte", async () => {
		const { responder, crew, operation, alert } = await setUp()
		const [entry] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ALERT_RAISED')))
		if (!entry) throw new Error('no ALERT_RAISED entry')

		const found = await responder.caller.alert.forLogEntry({ logEntryId: entry.id })
		expect(found?.id).toBe(alert.id)
		await expect(crew.caller.alert.forLogEntry({ logEntryId: entry.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('acknowledging an Alerte', () => {
	it('stops the escalation: no ALERT_ESCALATED once taken in charge', async () => {
		const { responder, operation, alert } = await setUp()
		await responder.caller.alert.acknowledge({ id: alert.id })

		await escalateDueAlerts(new Date(Date.now() + ALERT_ESCALATION_DELAY_MS + 60_000))

		const escalated = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ALERT_ESCALATED')))
		expect(escalated).toHaveLength(0)
	})
})

describe('alert.forLogEntry on an older Alerte', () => {
	it("opens the Alerte the entry belongs to, not the Moyen's newest", async () => {
		const { responder, crew, operation, alert } = await setUp()
		const [firstEntry] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ALERT_RAISED')))
		if (!firstEntry) throw new Error('no ALERT_RAISED entry')

		await crew.caller.alert.lift({ id: alert.id })
		await new Promise((resolve) => setTimeout(resolve, 20))
		const second = await crew.caller.alert.raiseSos({ operationId: operation.id })
		expect(second.id).not.toBe(alert.id)

		const found = await responder.caller.alert.forLogEntry({ logEntryId: firstEntry.id })
		expect(found?.id).toBe(alert.id)
	})
})
