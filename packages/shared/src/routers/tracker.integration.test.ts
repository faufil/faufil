import {
	and,
	authMembers,
	db,
	eq,
	instanceManagers,
	organizationTrackers,
	pool,
	trackers,
} from '@faufil/db'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('organizationTracker router (Mes balises registry + binding)', () => {
	it('creates, lists, updates and deletes a registry device (health mirror null until first report)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const created = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: '!a1b2c3d4',
			mode: 'private',
			label: 'Balise Alpha',
		})
		expect(created.kind).toBe('meshtastic')
		expect(created.mode).toBe('private')
		expect(created.lastBatteryLevel).toBeNull()
		expect(created.lastSeenAt).toBeNull()

		const listed = await caller.organizationTracker.list({ organizationId: org.id })
		expect(listed.map((d) => d.id)).toContain(created.id)

		const updated = await caller.organizationTracker.update({
			id: created.id,
			nodeId: '!a1b2c3d4',
			mode: 'public',
			label: 'Balise Alpha (publique)',
		})
		expect(updated.mode).toBe('public')
		expect(updated.label).toBe('Balise Alpha (publique)')

		await caller.organizationTracker.delete({ id: created.id })
		const after = await caller.organizationTracker.list({ organizationId: org.id })
		expect(after.map((d) => d.id)).not.toContain(created.id)
	})

	it('resolves each device status server-side in the list — freshness + battery', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		// Never seen → lost.
		const neverSeen = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: `!${crypto.randomUUID().slice(0, 8)}`,
			mode: 'private',
			label: 'Never',
		})
		// Fresh + well-charged → active.
		const fresh = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: `!${crypto.randomUUID().slice(0, 8)}`,
			mode: 'private',
			label: 'Fresh',
		})
		await db
			.update(organizationTrackers)
			.set({ lastSeenAt: new Date(), lastBatteryLevel: 90 })
			.where(eq(organizationTrackers.id, fresh.id))
		// Fresh but low battery → low_battery.
		const lowBat = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: `!${crypto.randomUUID().slice(0, 8)}`,
			mode: 'private',
			label: 'LowBat',
		})
		await db
			.update(organizationTrackers)
			.set({ lastSeenAt: new Date(), lastBatteryLevel: 5 })
			.where(eq(organizationTrackers.id, lowBat.id))

		const status = new Map(
			(await caller.organizationTracker.list({ organizationId: org.id })).map((d) => [
				d.id,
				d.status,
			]),
		)
		expect(status.get(neverSeen.id)).toBe('lost')
		expect(status.get(fresh.id)).toBe('active')
		expect(status.get(lowBat.id)).toBe('low_battery')
	})

	it('rejects a duplicate node id within the Organization (CONFLICT)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: '!dup00001',
			mode: 'private',
			label: 'First',
		})
		await expect(
			caller.organizationTracker.create({
				organizationId: org.id,
				nodeId: '!dup00001',
				mode: 'private',
				label: 'Second',
			}),
		).rejects.toThrow(/already exists/i)
	})

	it('rejects registry writes from a non-Editor of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		await expect(
			createCaller(memberCtx).organizationTracker.create({
				organizationId: org.id,
				nodeId: '!nope0001',
				mode: 'private',
				label: 'Nope',
			}),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('binds a device to a Moyen, surfaces it in the affectation history, then unbinds', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)

		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: '!bind0001',
			mode: 'private',
			label: 'Balise à binder',
		})

		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: operation.id,
			assetId: asset.id,
		})

		const history = await caller.organizationTracker.bindingHistory({
			organizationTrackerId: device.id,
		})
		expect(history).toHaveLength(1)
		expect(history[0]).toMatchObject({
			trackerId,
			operationId: operation.id,
			operationName: operation.name,
			operationStatus: operation.status,
			assetId: asset.id,
			assetName: asset.name,
		})

		await caller.organizationTracker.unbind({ trackerId })
		const afterUnbind = await caller.organizationTracker.bindingHistory({
			organizationTrackerId: device.id,
		})
		// Unbind ends the binding, it does not delete it — the affectation stays in history.
		expect(afterUnbind).toHaveLength(1)
		expect(afterUnbind[0]?.endedAt).not.toBeNull()
	})

	it('rejects a second live binding for the same device until the first is ended', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const first = await createOperationWithAssetAs(ctx, org.id)
		const second = await createOperationWithAssetAs(ctx, org.id)
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: '!bind0003',
			mode: 'private',
			label: 'Double-bind',
		})

		const { trackerId } = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: first.operation.id,
			assetId: first.asset.id,
		})
		// A second bind while the first is live is refused…
		await expect(
			caller.organizationTracker.bind({
				organizationTrackerId: device.id,
				operationId: second.operation.id,
				assetId: second.asset.id,
			}),
		).rejects.toThrow(/live binding/i)

		// …but succeeds once the first is unbound.
		await caller.organizationTracker.unbind({ trackerId })
		const rebind = await caller.organizationTracker.bind({
			organizationTrackerId: device.id,
			operationId: second.operation.id,
			assetId: second.asset.id,
		})
		expect(rebind.trackerId).toBeTruthy()

		const history = await caller.organizationTracker.bindingHistory({
			organizationTrackerId: device.id,
		})
		expect(history).toHaveLength(2)
	})

	it('bind rejects a Moyen that belongs to another Operation (BAD_REQUEST)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const other = await createOperationWithAssetAs(ctx, org.id)
		const device = await caller.organizationTracker.create({
			organizationId: org.id,
			nodeId: '!bind0002',
			mode: 'private',
			label: 'Wrong-op bind',
		})
		await expect(
			caller.organizationTracker.bind({
				organizationTrackerId: device.id,
				operationId: operation.id,
				assetId: other.asset.id,
			}),
		).rejects.toThrow(/does not belong/i)
	})
})

describe('tracker.listPublicMeshtasticNodes (public daemon discovery)', () => {
	async function seedBinding(
		organizationId: string,
		operationId: string,
		assetId: string,
		nodeId: string,
		mode: 'private' | 'public',
		ended = false,
	) {
		const orgTrackerId = crypto.randomUUID()
		await db.insert(organizationTrackers).values({
			id: orgTrackerId,
			organizationId,
			kind: 'meshtastic',
			mode,
			nodeId,
			label: 'Balise',
		})
		await db.insert(trackers).values({
			id: crypto.randomUUID(),
			operationId,
			kind: 'meshtastic',
			label: 'binding',
			secretHash: null,
			assetId,
			organizationTrackerId: orgTrackerId,
			endedAt: ended ? new Date() : null,
		})
	}

	it('lists the node ids of active public bindings cross-op, excluding private + ended', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const publicNode = `!${crypto.randomUUID().slice(0, 8)}`
		const privateNode = `!${crypto.randomUUID().slice(0, 8)}`
		const endedNode = `!${crypto.randomUUID().slice(0, 8)}`
		await seedBinding(org.id, operation.id, asset.id, publicNode, 'public')
		await seedBinding(org.id, operation.id, asset.id, privateNode, 'private')
		await seedBinding(org.id, operation.id, asset.id, endedNode, 'public', true)
		await db.insert(instanceManagers).values({ userId })

		const nodes = (await createCaller(ctx).tracker.listPublicMeshtasticNodes()).map((n) => n.nodeId)
		expect(nodes).toContain(publicNode)
		expect(nodes).not.toContain(privateNode) // private mode → not on the public broker
		expect(nodes).not.toContain(endedNode) // binding ended → no longer active
	})

	it('is Instance-Manager gated (FORBIDDEN for a non-IM)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		await expect(createCaller(ctx).tracker.listPublicMeshtasticNodes()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})
