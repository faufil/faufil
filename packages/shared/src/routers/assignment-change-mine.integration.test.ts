import { and, assignments, db, eq, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { RealtimeEvent } from '../realtime-events'

afterAll(async () => {
	await pool.end()
})

// Replaces the removed Asset Change Request entity: the
// switch is now immediate, no PC approval step. Same test shape the deleted
// asset-change-request router test used for its own create/availableAssets
// (role floor, toggle, availability rules), reused here against the new
// self-service mutation on `assignment`.
describe('assignment.changeMine / listAvailableAssetsForChange', () => {
	// PC-side ctx creates the Operation (Operation Admin by construction) and a
	// second Asset in the same Organization for `userId` (assigned to
	// `currentAsset`, role `role`) to switch onto.
	async function setUp(role: 'MEMBER' | 'OBSERVER' | 'EDITOR' | 'ADMIN' | 'ACTEUR' = 'MEMBER') {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: currentAsset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: currentAsset.id,
		})

		const targetAsset = await createCaller(ctx).asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: currentAsset.statusId,
		})

		return { ctx, org, operation, currentAsset, targetAsset, userId, userCtx }
	}

	it('switches the caller onto the target Asset immediately, closing the old Assignment (AC1/AC2)', async () => {
		const { operation, currentAsset, targetAsset, userId, userCtx } = await setUp()

		const result = await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(result.assetId).toBe(targetAsset.id)
		expect(result.endedAt).toBeNull()

		const [oldAssignment] = await db
			.select()
			.from(assignments)
			.where(and(eq(assignments.assetId, currentAsset.id), eq(assignments.userId, userId)))
		expect(oldAssignment?.endedAt).not.toBeNull()
	})

	it('never touches another crew member already on either the current or the target Asset (AC2)', async () => {
		const { ctx, operation, org, currentAsset, targetAsset, userCtx } = await setUp()

		// A second crew member sharing `currentAsset` with the switching caller,
		// and a third already on `targetAsset` — neither's Assignment must move.
		const { userId: stayingUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: stayingUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const staying = await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: stayingUserId,
			assetId: currentAsset.id,
		})

		const { userId: alreadyThereUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: alreadyThereUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const alreadyThere = await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: alreadyThereUserId,
			assetId: targetAsset.id,
		})

		await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		const [stayingRow] = await db.select().from(assignments).where(eq(assignments.id, staying.id))
		expect(stayingRow?.endedAt).toBeNull()
		const [alreadyThereRow] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.id, alreadyThere.id))
		expect(alreadyThereRow?.endedAt).toBeNull()
	})

	it('writes an ASSIGNMENT_CHANGED Journal entry attributed to the crew member, naming both Assets (AC3)', async () => {
		const { operation, currentAsset, targetAsset, userCtx, userId } = await setUp()

		// `logSystemEvent` is fire-and-forget (failure isolation) — same
		// "subscribe first, await the live event" precedent as
		// log-entry.integration.test.ts's own `logSystemEvent` test, rather than
		// racing a `logEntry.list` poll against the mutation's own return.
		// `setUp()`'s own `asset.create` call also logs (fire-and-forget) and can
		// still be in flight, so filter on `code` rather than trusting the first
		// `logEntry.created` this subscription sees.
		const subscription = await createCaller(userCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()

		await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		let event: Extract<RealtimeEvent, { type: 'logEntry.created' }> | null = null
		for (let i = 0; i < 10; i++) {
			const candidate = await nextEventOfType(iterator, 'logEntry.created')
			if (candidate.code === 'ASSIGNMENT_CHANGED') {
				event = candidate
				break
			}
		}
		await iterator.return?.()
		if (!event) throw new Error('no ASSIGNMENT_CHANGED logEntry.created event received')
		expect(event).toMatchObject({
			code: 'ASSIGNMENT_CHANGED',
			authorId: userId,
			visibility: 'OPERATION',
			targetId: targetAsset.id,
		})
		expect(event.content).toContain(currentAsset.name)
		expect(event.content).toContain(targetAsset.name)
	})

	it('emits assignment.changed on the raw channel and assignment.selfChanged with both Asset names (AC3/AC4)', async () => {
		const { operation, currentAsset, targetAsset, userCtx, userId } = await setUp()

		const subscription = await createCaller(userCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		let nextEvent: Promise<RealtimeEvent> = nextEventOfType(iterator, 'assignment.changed')

		await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(await nextEvent).toMatchObject({
			type: 'assignment.changed',
			operationId: operation.id,
			userId,
			assetId: targetAsset.id,
		})

		// Emitted right after `assignment.changed` within the same mutation, so
		// already queued on this subscription by the time we ask for it.
		nextEvent = nextEventOfType(iterator, 'assignment.selfChanged')
		expect(await nextEvent).toMatchObject({
			type: 'assignment.selfChanged',
			operationId: operation.id,
			userId,
			fromAssetName: currentAsset.name,
			toAssetName: targetAsset.name,
		})
		await iterator.return?.()
	})

	it('assignment.changed (but not assignment.selfChanged) reaches the merged field channel (AC5b)', async () => {
		const { operation, targetAsset, userCtx, userId } = await setUp()

		const subscription = await createCaller(userCtx).realtime.subscribeField({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const nextChanged = nextEventOfType(iterator, 'assignment.changed')

		await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(await nextChanged).toMatchObject({
			type: 'assignment.changed',
			operationId: operation.id,
			userId,
			assetId: targetAsset.id,
		})

		// No alert to teammates: `assignment.selfChanged` is App
		// PC-toast-only, deliberately absent from `subscribeField`'s cases, so
		// nothing will ever satisfy this `.next()` call. Race it against a timeout
		// to prove that — but deliberately never `iterator.return()` afterward:
		// async generators serialize `.next()`/`.return()` calls in strict FIFO
		// order, so returning while this call is still the oldest one queued would
		// wait behind it forever (it never resolves) and hang the test. The one
		// leaked bus listener is harmless at test-process scale (`setMaxListeners(0)`,
		// see event-bus.ts's own comment).
		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			nextEventOfType(iterator, 'assignment.selfChanged'),
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 300)),
		])
		expect(raced).toBe(timedOut)
	})

	it('allows changeMine from an ACTEUR, same as a Membre', async () => {
		const { operation, targetAsset, userCtx } = await setUp('ACTEUR')

		const result = await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(result.assetId).toBe(targetAsset.id)
	})

	it('rejects changeMine from an Observateur even when assigned (FORBIDDEN) (AC7)', async () => {
		const { operation, targetAsset, userCtx } = await setUp('OBSERVER')

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: targetAsset.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('rejects changeMine when selfServiceAssetChangeEnabled is off, even for a Membre (BAD_REQUEST) (AC6)', async () => {
		const { ctx, operation, targetAsset, userCtx } = await setUp()
		await createCaller(ctx).operation.update({
			id: operation.id,
			selfServiceAssetChangeEnabled: false,
		})

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: targetAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('rejects changeMine from someone outside the Operation (FORBIDDEN)', async () => {
		const { operation, targetAsset } = await setUp()
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		await expect(
			createCaller(outsiderCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: targetAsset.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('rejects changeMine targeting the current Asset itself (BAD_REQUEST)', async () => {
		const { operation, currentAsset, userCtx } = await setUp()

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: currentAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('rejects changeMine targeting a reserved ("hors service") Asset (BAD_REQUEST) (AC8)', async () => {
		const { ctx, operation, org, userCtx } = await setUp()
		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const reserved = statuses.find((s) => s.isReserved)
		if (!reserved) throw new Error('reserved status not seeded')
		const reservedAsset = await createCaller(ctx).asset.create({
			name: 'Hors Service',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: reserved.id,
		})

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: reservedAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('rejects changeMine targeting an `unavailable` Asset (BAD_REQUEST)', async () => {
		const { ctx, operation, org, userCtx } = await setUp()
		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		const pausedAsset = await createCaller(ctx).asset.create({
			name: 'En pause',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: unavailable.id,
		})

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: pausedAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('rejects changeMine targeting an Asset from a different Organization (BAD_REQUEST) (AC8)', async () => {
		const { ctx, operation, currentAsset, userCtx } = await setUp()
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		const otherOrgAsset = await createCaller(ctx).asset.create({
			name: 'Other Org Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: currentAsset.statusId,
		})

		await expect(
			createCaller(userCtx).assignment.changeMine({
				operationId: operation.id,
				assetId: otherOrgAsset.id,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('listAvailableAssetsForChange excludes the current Asset, reserved Assets, and other Organizations', async () => {
		const { ctx, operation, org, currentAsset, targetAsset, userCtx } = await setUp()

		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const reserved = statuses.find((s) => s.isReserved)
		if (!reserved) throw new Error('reserved status not seeded')
		await createCaller(ctx).asset.create({
			name: 'Hors Service',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: reserved.id,
		})
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		await createCaller(ctx).asset.create({
			name: 'Other Org Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: currentAsset.statusId,
		})

		const available = await createCaller(userCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})
		expect(available.map((a) => a.id)).toEqual([targetAsset.id])
	})

	it('listAvailableAssetsForChange excludes an `unavailable` Asset, like a reserved one', async () => {
		const { ctx, operation, org, targetAsset, userCtx } = await setUp()

		const statuses = await createCaller(ctx).assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await createCaller(ctx).asset.create({
			name: 'En pause',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: unavailable.id,
		})

		const available = await createCaller(userCtx).assignment.listAvailableAssetsForChange({
			operationId: operation.id,
		})
		expect(available.map((a) => a.id)).toEqual([targetAsset.id])
	})

	it('listAvailableAssetsForChange rejects someone outside the Operation (FORBIDDEN)', async () => {
		const { operation } = await setUp()
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		await expect(
			createCaller(outsiderCtx).assignment.listAvailableAssetsForChange({
				operationId: operation.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
