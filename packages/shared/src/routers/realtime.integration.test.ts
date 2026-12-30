import { and, assets, db, operationMembers, pool, positions } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	defaultZoneTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { User } from 'better-auth'
import type { RealtimeEvent } from '../realtime-events'
import { realtimeEventBus } from '../realtime-events'

afterAll(async () => {
	await pool.end()
})

describe('realtime router (generic channel; Position was the pilot domain, Message joined it later)', () => {
	it('subscribe yields an asset.position.updated event triggered by position.report', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		// createCaller wraps every call (including subscriptions) in a Promise that
		// resolves to the resolver's own return value — the async generator itself —
		// so it must be awaited once before iterating. Once unwrapped, calling
		// `.next()` (without awaiting it yet) registers the event-bus listener
		// synchronously, so triggering the mutation right after can't race the emit.
		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'asset.position.updated')

		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'asset.position.updated',
			assetId: asset.id,
			operationId: operation.id,
		})
	})

	it('filters out events from other operations, only yielding the subscribed operationId', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation: operationA, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operationA.id, userId, assetId: asset.id })

		const subscription = await caller.realtime.subscribe({ operationId: operationA.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'asset.position.updated')

		// Noise first — a synthetic event for an unrelated operationId, emitted
		// directly on the shared bus (not via a real position.report/recompute
		// round trip: that pipeline is already covered by the test above, and
		// driving a second one here just to prove filtering would leave an
		// unawaited recompute in flight past this test's end, racing the test
		// file's own afterAll `pool.end()`). Subscribed only to operationA, this
		// must not be what `nextEvent` resolves to.
		realtimeEventBus.emit('event', {
			type: 'asset.position.updated',
			...{ assetId: crypto.randomUUID(), operationId: crypto.randomUUID() },
			...{ lat: 10, lon: 10, organizationId: org.id },
			accuracy: 10,
			heading: null,
			speed: null,
			lastCapturedAt: new Date(),
			createdAt: new Date(),
			updatedAt: new Date(),
			places: [],
		})
		await caller.position.report({
			operationId: operationA.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({ type: 'asset.position.updated', operationId: operationA.id })
	})

	// The read-scoping floor: a non-member used to receive every event
	// of every type for any operationId they cared to guess.
	it('rejects a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await openedOperationWithAssetAs(ctx, org.id)

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const subscription = await createCaller(strangerCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		await expect(iterator.next()).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('yields a message.created event triggered by message.send', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime Message Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const team = await caller.team.create({
			name: 'Équipe Nord',
			operationId: operation.id,
			organizationId: org.id,
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'message.created') // after team.create's entry

		// The Operation's creator is its Admin — writes into any fil.
		const sent = await caller.message.send({
			operationId: operation.id,
			targetType: 'team',
			targetTeamId: team.id,
			text: 'En approche, ETA 5 min.',
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'message.created',
			id: sent.id,
			targetType: 'team',
			targetTeamId: team.id,
			operationId: operation.id,
			text: 'En approche, ETA 5 min.',
			authorName: 'Router Test User',
		})
	})

	it('yields a poiAssignment.created event triggered by poiAssignment.assign', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste avancé',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'poiAssignment.created')

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'poiAssignment.created',
			id: dispatch.id,
			operationId: operation.id,
			assetId: asset.id,
			poiId: poi.id,
		})
	})

	// Asset / Team / Assignment roster events on the same generic channel.
	// Each follows the message.created pattern above: subscribe, register the
	// listener synchronously via `.next()` (without awaiting yet), then trigger the
	// mutation so the emit can't race the listener.
	it('yields an asset.created event triggered by asset.create', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime Asset Create Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'asset.created')

		const created = await caller.asset.create({
			name: 'Ambulance 9',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: activeStatus.id,
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'asset.created',
			id: created.id,
			operationId: operation.id,
			name: 'Ambulance 9',
		})
	})

	// An Asset Status change is deliberately not its own event — it surfaces as an
	// asset.updated whose `statusId` reflects the new value.
	it('yields an asset.updated event carrying the new statusId on a Status change', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const nextStatus = statuses.find((s) => s.id !== asset.statusId)
		if (!nextStatus) throw new Error('no alternate status seeded')

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'asset.updated')

		await caller.asset.update({ id: asset.id, statusId: nextStatus.id })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'asset.updated',
			id: asset.id,
			operationId: operation.id,
			statusId: nextStatus.id,
		})
	})

	it('yields an asset.deleted event triggered by asset.delete', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'asset.deleted')

		await caller.asset.delete({ id: asset.id })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'asset.deleted',
			id: asset.id,
			operationId: operation.id,
		})
	})

	it('yields a team.created event triggered by team.create', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime Team Create Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'team.created')

		const team = await caller.team.create({
			name: 'Équipe Sud',
			operationId: operation.id,
			organizationId: org.id,
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'team.created',
			id: team.id,
			operationId: operation.id,
			name: 'Équipe Sud',
		})
	})

	it('yields an assignment.changed event triggered by assignment.assign', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const caller = createCaller(ctx)

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'assignment.changed')

		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'assignment.changed',
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})
	})

	it('yields a poi.created event triggered by poi.create', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime POI Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'poi.created')

		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste de commandement',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'poi.created',
			id: poi.id,
			operationId: operation.id,
			name: 'Poste de commandement',
		})
	})

	it('yields a poi.deleted event carrying only id + operationId', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime POI Delete Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'À supprimer',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'poi.deleted')

		await caller.poi.delete({ id: poi.id })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toEqual({ type: 'poi.deleted', id: poi.id, operationId: operation.id })
	})

	it('yields a zone.updated event when a Zone is raised via zone.setStatus', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Realtime Zone Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const zone = await caller.zone.create({
			operationId: operation.id,
			name: 'Zone interdite',
			type: 'interdite',
			zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
			geometry: {
				type: 'Polygon' as const,
				coordinates: [
					[
						[2.35, 48.85],
						[2.36, 48.85],
						[2.36, 48.86],
						[2.35, 48.86],
						[2.35, 48.85],
					] as [number, number][],
				],
			},
		})

		const subscription = await caller.realtime.subscribe({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'zone.updated')

		await caller.zone.setStatus({ id: zone.id, status: 'levé' })

		const event = await nextEvent
		await iterator.return?.()

		expect(event).toMatchObject({
			type: 'zone.updated',
			operationId: operation.id,
			zone: { id: zone.id, status: 'levé' },
		})
	})
})

describe('realtime.subscribeField (merged field channel)', () => {
	it('yields operation-wide domains with no extra authorization boundary (assignment.changed, asset.*, team.*, poi.*, poiAssignment.*/.routeUpdated)', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const team = await caller.team.create({
			name: 'Équipe Nord',
			operationId: operation.id,
			organizationId: org.id,
		})
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste avancé',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const subscription = await caller.realtime.subscribeField({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()

		// team.updated
		let nextEvent: Promise<RealtimeEvent> = nextEventOfType(iterator, 'team.updated')
		await caller.team.update({ id: team.id, name: 'Équipe Sud' })
		expect(await nextEvent).toMatchObject({ type: 'team.updated', id: team.id, name: 'Équipe Sud' })

		// assignment.changed
		nextEvent = nextEventOfType(iterator, 'assignment.changed')
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		expect(await nextEvent).toMatchObject({
			type: 'assignment.changed',
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})

		// asset.updated
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const nextStatus = statuses.find((s) => s.id !== asset.statusId)
		if (!nextStatus) throw new Error('no alternate status seeded')
		nextEvent = nextEventOfType(iterator, 'asset.updated')
		await caller.asset.update({ id: asset.id, statusId: nextStatus.id })
		expect(await nextEvent).toMatchObject({ type: 'asset.updated', id: asset.id })

		// poi.created (already created above, but a second one proves the live path)
		nextEvent = nextEventOfType(iterator, 'poi.created')
		const poi2 = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste secondaire',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.86,
			lon: 2.36,
		})
		expect(await nextEvent).toMatchObject({ type: 'poi.created', id: poi2.id })

		// poiAssignment.created then poiAssignment.acknowledged
		nextEvent = nextEventOfType(iterator, 'poiAssignment.created')
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		expect(await nextEvent).toMatchObject({ type: 'poiAssignment.created', id: dispatch.id })

		// poiAssignment.routeUpdated — a route's transient
		// `computing` status (posed before the RoutingProvider call, per
		// computeAndStorePoiAssignmentRoute) then its final one, both needed live
		// so App Terrain's own map can show the "Calcul de l'itinéraire…" loader
		// symmetrically with App PC, on top of the raw `realtime.subscribe` channel.
		const routeUpdatedEvents = (async () => {
			const computing = await nextEventOfType(iterator, 'poiAssignment.routeUpdated')
			const final = await nextEventOfType(iterator, 'poiAssignment.routeUpdated')
			return [computing, final] as const
		})()
		await caller.poiAssignment.recalculateRoute({ id: dispatch.id })
		const [computingRouteEvent, finalRouteEvent] = await routeUpdatedEvents
		expect(computingRouteEvent).toMatchObject({
			type: 'poiAssignment.routeUpdated',
			poiAssignmentId: dispatch.id,
			status: 'computing',
		})
		expect(finalRouteEvent).toMatchObject({
			type: 'poiAssignment.routeUpdated',
			poiAssignmentId: dispatch.id,
		})

		nextEvent = nextEventOfType(iterator, 'poiAssignment.acknowledged')
		await caller.poiAssignment.acknowledge({ id: dispatch.id })
		expect(await nextEvent).toMatchObject({ type: 'poiAssignment.acknowledged', id: dispatch.id })

		await iterator.return?.()
	})

	it('filters out events from other operations, only yielding the subscribed operationId', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation: operationA } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const subscription = await caller.realtime.subscribeField({ operationId: operationA.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const nextEvent = nextEventOfType(iterator, 'poi.created')

		// Noise first — a synthetic event for an unrelated operationId, same
		// approach the raw `realtime.subscribe` cross-operation test above uses.
		realtimeEventBus.emit('event', {
			type: 'poi.created',
			id: crypto.randomUUID(),
			operationId: crypto.randomUUID(),
			name: 'Autre opération',
			poiTypeId: crypto.randomUUID(),
			lat: 0,
			lon: 0,
			address: null,
			dangerous: false,
			createdByUserId: null,
			temporary: false,
			importBatchId: null,
			archivedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		})
		const poi = await caller.poi.create({
			operationId: operationA.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operationA.id),
			lat: 48.85,
			lon: 2.35,
		})

		const event = await nextEvent
		await iterator.return?.()
		expect(event).toMatchObject({ type: 'poi.created', id: poi.id, operationId: operationA.id })
	})

	// The read-scoping floor: every event type except
	// asset.position.updated/message.created used to pass through unfiltered
	// for any operationId a non-member cared to guess.
	it('rejects a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await openedOperationWithAssetAs(ctx, org.id)

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const subscription = await createCaller(strangerCtx).realtime.subscribeField({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		await expect(iterator.next()).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it("only yields asset.position.updated for the caller's own Organization (Organization boundary, preserved)", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		const otherAsset = await caller.asset.create({
			name: 'Other Org Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const { userId: otherUserId, ctx: otherCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: otherUserId,
			organizationId: otherOrg.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: otherUserId,
			assetId: otherAsset.id,
		})

		const subscription = await caller.realtime.subscribeField({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()

		// Single pending `.next()` reused across both halves — same pattern as
		// the equivalent test for the now-removed dedicated procedure.
		await createCaller(otherCtx).position.report({
			operationId: operation.id,
			lat: 49.0,
			lon: 3.0,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const pendingNext = iterator.next()
		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			pendingNext,
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 500)),
		])
		expect(raced).toBe(timedOut)

		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const own = await pendingNext
		expect(own.done).toBe(false)
		expect(own.value).toMatchObject({ type: 'asset.position.updated', operationId: operation.id })
		await iterator.return?.()
	})

	it("re-resolves the caller's own Organization per event — a mid-connection reassignment changes what's visible", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const orgA = await createOrganizationAs(ctx)
		const { operation, asset: assetA } = await openedOperationWithAssetAs(ctx, orgA.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: assetA.id })

		const orgB = await createParticipatingOrganizationAs(ctx, operation.id)
		const assetB = await caller.asset.create({
			name: 'Org B Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: orgB.id,
			operationId: operation.id,
			statusId: assetA.statusId,
		})

		const subscription = await caller.realtime.subscribeField({ operationId: operation.id })
		const iterator = subscription[Symbol.asyncIterator]()

		// While assigned to Org A's Asset, an Org B position report must not
		// surface. Emitted directly on the bus (no real `position.report`/MQTT
		// round trip needed): the event carries its Organization.
		const pendingNext = iterator.next()
		realtimeEventBus.emit('event', {
			type: 'asset.position.updated',
			...{ assetId: assetB.id, operationId: operation.id, organizationId: orgB.id },
			...{ lat: 1, lon: 1 },
			accuracy: 10,
			heading: null,
			speed: null,
			lastCapturedAt: new Date(),
			createdAt: new Date(),
			updatedAt: new Date(),
			places: [],
		})
		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			pendingNext,
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 500)),
		])
		expect(raced).toBe(timedOut)

		// Reassigned mid-connection to Org B's own Asset — the exact same event
		// type must now surface, since the caller's own Organization changed
		// without the subscription having been re-opened. `nextEventOfType`
		// (not the still-pending `pendingNext` from above) since `assign` itself
		// also emits an `assignment.changed` onto the same stream, which would
		// otherwise resolve `pendingNext` first.
		const nextPositionEvent = nextEventOfType(iterator, 'asset.position.updated')
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: assetB.id })
		realtimeEventBus.emit('event', {
			type: 'asset.position.updated',
			...{ assetId: assetB.id, operationId: operation.id, organizationId: orgB.id },
			...{ lat: 2, lon: 2 },
			accuracy: 10,
			heading: null,
			speed: null,
			lastCapturedAt: new Date(),
			createdAt: new Date(),
			updatedAt: new Date(),
			places: [],
		})
		const event = await nextPositionEvent
		await iterator.return?.()
		expect(event).toMatchObject({ type: 'asset.position.updated', assetId: assetB.id })
	})

	it("only yields message.created within the caller's own audience (audience boundary)", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const operation = await adminCaller.operation.create({
			name: 'Field Realtime Message Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const team = await adminCaller.team.create({
			name: 'Alpha',
			operationId: operation.id,
			organizationId: org.id,
		})
		const statuses = await adminCaller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')
		const asset = await adminCaller.asset.create({
			name: 'Ambulance',
			assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			teamId: team.id,
			statusId: activeStatus.id,
		})
		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: memberUserId,
			assetId: asset.id,
		})
		const otherTeam = await adminCaller.team.create({
			name: 'Bravo',
			operationId: operation.id,
			organizationId: org.id,
		})

		const subscription = await createCaller(memberCtx).realtime.subscribeField({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()

		// Single pending `.next()` reused across both halves — `send` emits
		// synchronously inline, so `.next()` must be registered first. A sibling
		// Team's fil (Bravo) — sharing the Organization is not enough for a
		// field Membre (only a PC Éditeur/Observateur gets that reach).
		const pendingNext = iterator.next()
		await adminCaller.message.send({
			operationId: operation.id,
			targetType: 'team',
			targetTeamId: otherTeam.id,
			text: 'Bravo only',
		})
		const timedOut = Symbol('timed out')
		const raced = await Promise.race([
			pendingNext,
			new Promise((resolve) => setTimeout(() => resolve(timedOut), 500)),
		])
		expect(raced).toBe(timedOut)

		await adminCaller.message.send({
			operationId: operation.id,
			targetType: 'operation',
			text: 'Op-wide',
		})
		const own = await pendingNext
		expect(own.done).toBe(false)
		expect(own.value).toMatchObject({ type: 'message.created', text: 'Op-wide' })
		await iterator.return?.()
	})
})
