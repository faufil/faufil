import { alerts, and, db, eq, logEntries, operationMembers, pool, users } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { sendAlertEmails } from '../alert-email'
import { escalateDueAlerts } from '../alert-escalation'
import { notificationKeysOf } from '../push/collapse-keys'
import { resolveRecipients } from '../push/resolve-recipients'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Responsables d'alerte, recipients, escalation and e-mail.
async function setUp() {
	const { userId: adminId, ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	await admin.operation.update({ id: operation.id, status: 'ACTIVE' })

	async function addMember(role: 'EDITOR' | 'MEMBER' | 'OBSERVER') {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		return { userId, caller: createCaller(ctx) }
	}

	const crew = await addMember('MEMBER')
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crew.userId,
		assetId: asset.id,
	})
	return { admin, adminId, operation, asset, addMember, crew }
}

async function raisedEntry(operationId: string, code: 'ALERT_RAISED' | 'ALERT_ESCALATED') {
	const [row] = await db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))
	if (!row) throw new Error(`no ${code} entry`)
	return {
		id: row.id,
		operationId: row.operationId,
		authorId: row.authorId as string,
		code,
		level: row.level ?? '3',
		targetType: row.targetType,
		targetId: row.targetId,
	}
}

describe('operation.setAlertResponders', () => {
	it('designates members, refuses an Observateur, and journals the change', async () => {
		const { admin, operation, addMember } = await setUp()
		const first = await addMember('MEMBER')
		const observer = await addMember('OBSERVER')

		await expect(
			admin.operation.setAlertResponders({
				operationId: operation.id,
				userIds: [first.userId, observer.userId],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		const saved = await admin.operation.setAlertResponders({
			operationId: operation.id,
			userIds: [first.userId],
		})
		expect(saved.map((r) => r.userId)).toEqual([first.userId])
		expect(await admin.operation.listAlertResponders({ operationId: operation.id })).toHaveLength(1)

		const journal = await db
			.select()
			.from(logEntries)
			.where(
				and(
					eq(logEntries.operationId, operation.id),
					eq(logEntries.code, 'OPERATION_SETTINGS_CHANGED'),
				),
			)
		expect(journal.some((entry) => entry.content.includes("Responsables d'alerte"))).toBe(true)
	})

	it('is reserved to Admin and Éditeur of the Operation', async () => {
		const { operation, crew } = await setUp()
		await expect(
			crew.caller.operation.setAlertResponders({ operationId: operation.id, userIds: [] }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('Alerte recipients and rights', () => {
	it('notifies only the two Responsables of a SOS, by push recipients and by e-mail', async () => {
		const { admin, operation, addMember, crew } = await setUp()
		const r1 = await addMember('MEMBER')
		const r2 = await addMember('MEMBER')
		await addMember('EDITOR')
		await addMember('MEMBER')
		await admin.operation.setAlertResponders({
			operationId: operation.id,
			userIds: [r1.userId, r2.userId],
		})

		await crew.caller.alert.raiseSos({ operationId: operation.id })
		const entry = await raisedEntry(operation.id, 'ALERT_RAISED')
		const recipients = await resolveRecipients(entry)
		expect([...recipients].sort()).toEqual([r1.userId, r2.userId].sort())

		const sent: Array<{ to: string; subject: string; html: string }> = []
		await sendAlertEmails(entry, recipients, async (mail) => {
			sent.push(mail)
		})
		const expectedAddresses = (
			await db.select({ email: users.email }).from(users).where(eq(users.id, r1.userId))
		).concat(await db.select({ email: users.email }).from(users).where(eq(users.id, r2.userId)))
		expect(sent.map((mail) => mail.to).sort()).toEqual(expectedAddresses.map((a) => a.email).sort())
		const mail = sent[0]
		expect(mail?.subject).toContain('SOS')
		expect(mail?.html).toContain(`/operations/${operation.id}`)
		// Categorical: no position, no person's name.
		const [crewUser] = await db.select().from(users).where(eq(users.id, crew.userId))
		expect(mail?.html).not.toContain(crewUser?.name ?? '\u0000')
		expect(mail?.html).not.toMatch(/\d+\.\d{4,}/)
	})

	it('falls back to every Admin and Éditeur when no Responsable is designated', async () => {
		const { adminId, operation, addMember, crew } = await setUp()
		const editor = await addMember('EDITOR')
		await addMember('MEMBER')
		await crew.caller.alert.raiseSos({ operationId: operation.id })
		const recipients = await resolveRecipients(await raisedEntry(operation.id, 'ALERT_RAISED'))
		expect([...recipients].sort()).toEqual([adminId, editor.userId].sort())
	})

	it('lets a Responsable of role Membre acknowledge and lift', async () => {
		const { admin, operation, addMember, crew } = await setUp()
		const responder = await addMember('MEMBER')
		const bystander = await addMember('MEMBER')
		await admin.operation.setAlertResponders({
			operationId: operation.id,
			userIds: [responder.userId],
		})
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })

		await expect(bystander.caller.alert.acknowledge({ id: alert.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		expect(await responder.caller.alert.acknowledge({ id: alert.id })).toMatchObject({
			state: 'acknowledged',
		})
		expect(await responder.caller.alert.lift({ id: alert.id })).toMatchObject({ state: 'closed' })
	})
})

describe('escalation', () => {
	async function openAlert(operationId: string, assetId: string, userId: string, cause = 'sos') {
		const [row] = await db
			.insert(alerts)
			.values({ id: generateId(), operationId, assetId, userId, cause: cause as 'sos' })
			.returning()
		if (!row) throw new Error('insert failed')
		return row
	}
	const minutesAfter = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000)

	it('escalates an Alerte unattended for 10 minutes once, and only once', async () => {
		const { admin, adminId, operation, addMember, crew } = await setUp()
		const responder = await addMember('MEMBER')
		const editor = await addMember('EDITOR')
		await admin.operation.setAlertResponders({
			operationId: operation.id,
			userIds: [responder.userId],
		})
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })

		// The dev database is shared: other runs' leftovers are escalated too, so the
		// assertions read this Alerte's own row rather than the pass's global count.
		const escalatedAtOf = async () =>
			(await db.select().from(alerts).where(eq(alerts.id, alert.id)))[0]?.escalatedAt
		await escalateDueAlerts(minutesAfter(alert.openedAt, 9))
		expect(await escalatedAtOf()).toBeNull()
		const eleven = minutesAfter(alert.openedAt, 11)
		await escalateDueAlerts(eleven)
		expect(await escalatedAtOf()).toEqual(eleven)
		await escalateDueAlerts(minutesAfter(alert.openedAt, 30))
		expect(await escalatedAtOf()).toEqual(eleven)

		const [row] = await db.select().from(alerts).where(eq(alerts.id, alert.id))
		expect(row?.escalatedAt).not.toBeNull()
		const escalations = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'ALERT_ESCALATED')))
		expect(escalations).toHaveLength(1)
		expect(escalations[0]?.level).toBe('4')

		const escalatedEntry = await raisedEntry(operation.id, 'ALERT_ESCALATED')
		const recipients = await resolveRecipients(escalatedEntry)
		expect([...recipients].sort()).toEqual([adminId, editor.userId, responder.userId].sort())

		// The push carries the id the phone already shows the Alerte under. The
		// escalation rings under its own key and is shown under the opening's.
		const raised = await raisedEntry(operation.id, 'ALERT_RAISED')
		expect(await notificationKeysOf(raised)).toEqual({
			collapseKey: `alert-${alert.id}`,
			displayKey: `alert-${alert.id}`,
			alertId: alert.id,
			alertCause: 'sos',
		})
		expect(await notificationKeysOf(escalatedEntry)).toMatchObject({
			collapseKey: `alert-${alert.id}-escalated`,
			displayKey: `alert-${alert.id}`,
		})
	})

	it('does not escalate an Alerte acknowledged before 10 minutes', async () => {
		const { admin, operation, crew } = await setUp()
		const alert = await crew.caller.alert.raiseSos({ operationId: operation.id })
		await admin.alert.acknowledge({ id: alert.id })
		await escalateDueAlerts(minutesAfter(alert.openedAt, 60))
		const [row] = await db.select().from(alerts).where(eq(alerts.id, alert.id))
		expect(row?.escalatedAt).toBeNull()
	})

	it('never escalates battery_low', async () => {
		const { operation, asset, crew } = await setUp()
		const alert = await openAlert(operation.id, asset.id, crew.userId, 'battery_low')
		await escalateDueAlerts(minutesAfter(alert.openedAt, 60))
		const [row] = await db.select().from(alerts).where(eq(alerts.id, alert.id))
		expect(row?.escalatedAt).toBeNull()
	})
})
