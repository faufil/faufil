import { and, db, operationMembers, pool, teams } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import { createNotificationDispatcher, startNotificationDispatcher } from '../push/dispatcher'
import { resolveRecipients } from '../push/resolve-recipients'
import type { NotificationPayload, NotificationTransport } from '../push/transport'
import { logSystemEvent } from '../system-journal'
import { listDevicesForUsers } from './device'

afterAll(async () => {
	await pool.end()
})

describe('push notification dispatch', () => {
	function recordingTransport(): NotificationTransport & {
		calls: Array<{ address: string; payload: NotificationPayload }>
	} {
		const calls: Array<{ address: string; payload: NotificationPayload }> = []
		return {
			channel: 'unifiedpush',
			calls,
			async deliver(address, payload) {
				calls.push({ address, payload })
				return 'delivered'
			},
		}
	}

	// Wire a dispatcher with a recording transport but the REAL resolver + device lookup, and
	// subscribe it to the in-process realtime bus for the duration of `run` (then detach).
	async function withDispatcher(
		transport: NotificationTransport,
		run: () => Promise<void>,
	): Promise<void> {
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients,
			listDevices: (userIds) =>
				listDevicesForUsers(userIds).then((rows) =>
					rows.map((row) => ({ channel: row.channel, address: row.address })),
				),
			pruneAddress: async () => 0,
		})
		const stop = startNotificationDispatcher(dispatcher)
		try {
			await run()
		} finally {
			stop()
		}
	}

	it("pushes an assignment to the assignee's device, not the actor's", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const { userId: assigneeId, ctx: assigneeCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: assigneeId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const assigneeAddress = `https://ntfy.example.test/up/${crypto.randomUUID()}`
		const adminAddress = `https://ntfy.example.test/up/${crypto.randomUUID()}`
		await createCaller(assigneeCtx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: assigneeAddress,
		})
		await createCaller(adminCtx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: adminAddress,
		})

		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await createCaller(adminCtx).assignment.assign({
				operationId: operation.id,
				userId: assigneeId,
				assetId: asset.id,
			})
			await waitFor(async () => (transport.calls.length > 0 ? transport.calls : undefined), 8000)
		})

		expect(transport.calls).toHaveLength(1)
		expect(transport.calls[0].address).toBe(assigneeAddress)
		expect(transport.calls[0].payload).toMatchObject({
			code: 'ASSIGNMENT_CHANGED',
			operationId: operation.id,
			target: 'Me',
			renderMode: 'alert',
		})
		expect(transport.calls[0].payload.logEntryId).toMatch(/.+/)
		// The actor's own device is never notified of their own action.
		expect(transport.calls.map((call) => call.address)).not.toContain(adminAddress)
	})

	it('does not push a self-assignment back to the actor (actor excluded)', async () => {
		const { userId: adminId, ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		// The Operation creator is already an ADMIN member, so they can self-assign.
		await createCaller(adminCtx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: `https://ntfy.example.test/up/${crypto.randomUUID()}`,
		})

		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await createCaller(adminCtx).assignment.assign({
				operationId: operation.id,
				userId: adminId,
				assetId: asset.id,
			})
			// Let the fire-and-forget dispatch run, then assert it stayed silent.
			await new Promise((resolve) => setTimeout(resolve, 500))
		})

		expect(transport.calls).toHaveLength(0)
	})

	// Set up an Operation with an Asset whose crew member has a registered Android
	// device (the recipient for every crew-targeted event below); the admin is the actor.
	async function setupCrewedAsset() {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const { userId: crewId, ctx: crewCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await createCaller(adminCtx).assignment.assign({
			operationId: operation.id,
			userId: crewId,
			assetId: asset.id,
		})
		const crewAddress = `https://ntfy.example.test/up/${crypto.randomUUID()}`
		await createCaller(crewCtx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: crewAddress,
		})
		// The setup assignment's own `logSystemEvent` is fire-and-forget; let its
		// `logEntry.created` emit flush into the void (no dispatcher is subscribed yet) before a
		// test attaches its dispatcher, so the setup's ASSIGNMENT_CHANGED can't leak into it.
		await new Promise((resolve) => setTimeout(resolve, 300))
		return { adminCtx, org, operation, asset, crewAddress }
	}

	it("pushes a POI dispatch to the Moyen's crew", async () => {
		const { adminCtx, operation, asset, crewAddress } = await setupCrewedAsset()
		const poi = await createCaller(adminCtx).poi.create({
			operationId: operation.id,
			name: 'Cible',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await createCaller(adminCtx).poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await waitFor(async () => (transport.calls.length > 0 ? transport.calls : undefined), 8000)
		})
		const pushed = transport.calls.filter((call) => call.address === crewAddress)
		expect(pushed.some((call) => call.payload.code === 'POI_ASSIGNMENT_CREATED')).toBe(true)
		expect(pushed.every((call) => call.payload.renderMode === 'alert')).toBe(true)
	})

	// Arrival reaches the whole crew, including members other than whichever
	// device triggered it. `crewAddress` belongs to a *different* crew member than
	// the one calling `markArrived` (the actor is always excluded from their own
	// Notifications), so a push actually reaching it proves
	// the resolver looks at the Asset's crew, not the caller.
	it("pushes an arrival to the Moyen's crew, not just the crew member who triggered it", async () => {
		const { adminCtx, org, operation, asset, crewAddress } = await setupCrewedAsset()
		const poi = await createCaller(adminCtx).poi.create({
			operationId: operation.id,
			name: 'Cible',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const dispatch = await createCaller(adminCtx).poiAssignment.assign({
			poiId: poi.id,
			assetId: asset.id,
		})

		// A second crew member on the same Asset — this one calls markArrived.
		const { userId: arriverId, ctx: arriverCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: arriverId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await createCaller(adminCtx).assignment.assign({
			operationId: operation.id,
			userId: arriverId,
			assetId: asset.id,
		})

		const transport = recordingTransport()
		const arrivedPush = () =>
			transport.calls.some(
				(call) => call.address === crewAddress && call.payload.code === 'POI_ASSIGNMENT_ARRIVED',
			)
		await withDispatcher(transport, async () => {
			await createCaller(arriverCtx).poiAssignment.markArrived({ id: dispatch.id })
			await waitFor(async () => (arrivedPush() ? transport.calls : undefined), 8000)
		})
		expect(arrivedPush()).toBe(true)
	})

	it('pushes a PC-imposed status change to the crew', async () => {
		const { adminCtx, operation, asset, crewAddress } = await setupCrewedAsset()
		const statuses = await createCaller(adminCtx).assetStatus.list({ operationId: operation.id })
		const target =
			statuses.find((status) => status.code === 'unavailable') ??
			statuses.find((status) => status.id !== asset.statusId)
		if (!target) throw new Error('no alternate status')
		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await createCaller(adminCtx).asset.update({ id: asset.id, statusId: target.id })
			await waitFor(async () => (transport.calls.length > 0 ? transport.calls : undefined), 8000)
		})
		expect(
			transport.calls.some(
				(call) => call.address === crewAddress && call.payload.code === 'ASSET_STATUS_CHANGED',
			),
		).toBe(true)
	})

	it('pushes a team change to the crew', async () => {
		const { adminCtx, org, operation, asset, crewAddress } = await setupCrewedAsset()
		const teamId = crypto.randomUUID()
		await db.insert(teams).values({
			id: teamId,
			operationId: operation.id,
			organizationId: org.id,
			name: 'Bravo',
		})
		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			await createCaller(adminCtx).asset.update({ id: asset.id, teamId })
			await waitFor(async () => (transport.calls.length > 0 ? transport.calls : undefined), 8000)
		})
		expect(
			transport.calls.some(
				(call) => call.address === crewAddress && call.payload.code === 'ASSET_TEAM_CHANGED',
			),
		).toBe(true)
	})

	it('never pushes a system event with no resolver — opt-in by construction', async () => {
		const { adminCtx, operation, crewAddress } = await setupCrewedAsset()
		const transport = recordingTransport()
		await withDispatcher(transport, async () => {
			// A POI creation is a `system` Journal entry (POI_CREATED) with no resolver.
			await createCaller(adminCtx).poi.create({
				operationId: operation.id,
				name: 'X',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				lat: 48.8,
				lon: 2.3,
			})
			await new Promise((resolve) => setTimeout(resolve, 500))
		})
		expect(transport.calls.map((call) => call.address)).not.toContain(crewAddress)
	})
})
