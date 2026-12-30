import { assignments, db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { listDevicesForUsers } from '../routers/device'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { createNotificationDispatcher, startNotificationDispatcher } from './dispatcher'
import { resolveRecipients } from './resolve-recipients'
import type { NotificationPayload, NotificationTransport } from './transport'

afterAll(async () => {
	await pool.end()
})

type Caller = ReturnType<typeof createCaller>

async function joinAs(operationId: string, organizationId: string, role: 'MEMBER' | 'OBSERVER') {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId,
		organizationId,
		role,
	})
	return { userId, caller: createCaller(ctx) }
}

async function registerDevice(caller: Caller): Promise<string> {
	const address = `https://ntfy.example.test/up/${crypto.randomUUID()}`
	await caller.device.register({ platform: 'android', channel: 'unifiedpush', address })
	return address
}

// An Operation in preparation: the Admin and a crewmate on one Moyen, an Observer with a
// stray Assignment, and a member without a Moyen. Each has a phone.
async function setUp() {
	const { ctx: adminCtx, userId: adminId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)
	const crewmate = await joinAs(operation.id, org.id, 'MEMBER')
	const observer = await joinAs(operation.id, org.id, 'OBSERVER')
	const withoutAsset = await joinAs(operation.id, org.id, 'MEMBER')
	await admin.assignment.assign({ operationId: operation.id, userId: adminId, assetId: asset.id })
	await admin.assignment.assign({
		operationId: operation.id,
		userId: crewmate.userId,
		assetId: asset.id,
	})
	await db.insert(assignments).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: observer.userId,
		assetId: asset.id,
	})
	const phones = {
		admin: await registerDevice(admin),
		crewmate: await registerDevice(crewmate.caller),
		observer: await registerDevice(observer.caller),
		withoutAsset: await registerDevice(withoutAsset.caller),
	}
	return { admin, operation, phones }
}

async function recordPushes(run: () => Promise<void>) {
	const calls: Array<{ address: string; payload: NotificationPayload }> = []
	const transport: NotificationTransport = {
		channel: 'unifiedpush',
		async deliver(address, payload) {
			calls.push({ address, payload })
			return 'delivered'
		},
	}
	const stop = startNotificationDispatcher(
		createNotificationDispatcher({
			transports: [transport],
			resolveRecipients,
			listDevices: (userIds) =>
				listDevicesForUsers(userIds).then((rows) =>
					rows.map((row) => ({ channel: row.channel, address: row.address })),
				),
			pruneAddress: async () => 0,
		}),
	)
	try {
		await run()
		// The push is fire-and-forget after the Journal write: give it time to go out.
		await new Promise((resolve) => setTimeout(resolve, 500))
	} finally {
		stop()
	}
	return calls
}

describe('« Opération ouverte » push', () => {
	it('reaches each person assigned to a Moyen once, the author included', async () => {
		const { admin, operation, phones } = await setUp()
		const calls = await recordPushes(async () => {
			await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
		})
		expect(calls.map((call) => call.address).sort()).toEqual([phones.admin, phones.crewmate].sort())
		for (const { payload } of calls) {
			expect(payload).toMatchObject({
				code: 'OPERATION_OPENED',
				operationId: operation.id,
				target: 'Me',
				family: 'destination',
				renderMode: 'alert',
				displayKey: `operation-opened:${operation.id}`,
			})
		}
		// One Journal entry, one notification per phone.
		expect(new Set(calls.map((call) => call.payload.logEntryId)).size).toBe(1)
	})

	it('stays silent on a return to preparation and on the closure', async () => {
		const { admin, operation } = await setUp()
		const opened = await recordPushes(async () => {
			await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
		})
		expect(opened.length).toBeGreaterThan(0)
		const later = await recordPushes(async () => {
			await admin.operation.update({ id: operation.id, status: 'PREPARING' })
			await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		})
		expect(later).toEqual([])
	})

	it('rings again when the Operation opens a second time', async () => {
		const { admin, operation, phones } = await setUp()
		await recordPushes(async () => {
			await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
			await admin.operation.update({ id: operation.id, status: 'PREPARING' })
		})
		const reopened = await recordPushes(async () => {
			await admin.operation.update({ id: operation.id, status: 'ACTIVE' })
		})
		expect(reopened.map((call) => call.address).sort()).toEqual(
			[phones.admin, phones.crewmate].sort(),
		)
	})
})
