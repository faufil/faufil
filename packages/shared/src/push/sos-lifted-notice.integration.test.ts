import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { listDevicesForUsers } from '../routers/device'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'
import { createNotificationDispatcher, startNotificationDispatcher } from './dispatcher'
import { resolveRecipients } from './resolve-recipients'
import { sosLiftedNoticeOf } from './sos-lifted-notice'
import type { NotificationPayload, NotificationTransport } from './transport'

afterAll(async () => {
	await pool.end()
})

// Through the real lift, Journal entry, bus and device registry.
async function setUp() {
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
		role: 'MEMBER',
	})
	await admin.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	const crew = createCaller(ctx)
	const address = `https://ntfy.example.test/up/${crypto.randomUUID()}`
	await crew.device.register({ platform: 'android', channel: 'unifiedpush', address })
	return { admin, crew, operation, address }
}

async function recordPushes(
	run: (calls: ReadonlyArray<{ payload: NotificationPayload }>) => Promise<void>,
) {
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
			personalNoticeOf: sosLiftedNoticeOf,
			listDevices: (userIds) =>
				listDevicesForUsers(userIds).then((rows) =>
					rows.map((row) => ({ channel: row.channel, address: row.address })),
				),
			pruneAddress: async () => 0,
		}),
	)
	try {
		await run(calls)
	} finally {
		stop()
	}
	return calls
}

describe('« SOS levé » push', () => {
	it('reaches the person when the coordination lifts their SOS', async () => {
		const { admin, crew, operation, address } = await setUp()
		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		const calls = await recordPushes(async (seen) => {
			await admin.alert.lift({ id: alert.id })
			await waitFor(
				async () => seen.some((call) => call.payload.code === 'SOS_LIFTED') || undefined,
			)
		})
		const toPerson = calls.filter((call) => call.address === address)
		expect(toPerson.map((call) => call.payload)).toEqual([
			expect.objectContaining({
				code: 'SOS_LIFTED',
				target: 'Me',
				collapseKey: `alert-${alert.id}-lifted`,
			}),
		])
	})

	it('stays silent when the person lifts their own SOS', async () => {
		const { crew, operation, address } = await setUp()
		const alert = await crew.alert.raiseSos({ operationId: operation.id })
		const calls = await recordPushes(async () => {
			await crew.alert.lift({ id: alert.id })
			// Long enough for the bus and the lookups to have run.
			await new Promise((resolve) => setTimeout(resolve, 300))
		})
		expect(calls.filter((call) => call.address === address)).toEqual([])
	})
})
