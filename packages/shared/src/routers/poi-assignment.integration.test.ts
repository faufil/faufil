import {
	and,
	assets,
	assignments,
	db,
	eq,
	operationMembers,
	poiAssignmentRoutes,
	poiAssignments,
	pool,
} from '@faufil/db'
import { circlePolygon, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
	waitForFinalRoute,
	waitForTerminalRoute,
} from '../testing/router-harness'

import { recomputeAssignmentsCrossingZones } from '../poi-assignment-routing'
import { routingProvider } from '../routing'

afterAll(async () => {
	await pool.end()
})

describe('poiAssignment router', () => {
	it('assign ends the previous active dispatch for the same Asset (exclusivity)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const poi1 = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste 1',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
		})
		const poi2 = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste 2',
			poiTypeId,
			lat: 48.86,
			lon: 2.36,
		})

		const first = await caller.poiAssignment.assign({ poiId: poi1.id, assetId: asset.id })
		expect(first.endedAt).toBeNull()

		const second = await caller.poiAssignment.assign({ poiId: poi2.id, assetId: asset.id })
		expect(second.endedAt).toBeNull()

		expect(await caller.poiAssignment.listForPoi({ poiId: poi1.id })).toHaveLength(0)
		const stillActive = await caller.poiAssignment.listForPoi({ poiId: poi2.id })
		expect(stillActive.map((row) => row.assetId)).toEqual([asset.id])
	})

	// A well-formed but foreign assetId used to slip through unchecked,
	// dispatching another Operation's Moyen and writing this Operation's mission
	// status/notifications onto it.
	it('rejects assign when the dispatched Asset belongs to a different Operation than its destination POI', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { asset: foreignAsset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		await expect(
			caller.poiAssignment.assign({ poiId: poi.id, assetId: foreignAsset.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('does not enforce exclusivity on the POI side — several Assets can be dispatched at once', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: asset1 } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const asset2 = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset1.statusId,
		})
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset1.id })
		await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset2.id })

		const active = await caller.poiAssignment.listForPoi({ poiId: poi.id })
		expect(active.map((row) => row.assetId).sort()).toEqual([asset1.id, asset2.id].sort())
	})

	it('unassign ends the dispatch', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await caller.poiAssignment.unassign({ id: dispatch.id })

		expect(await caller.poiAssignment.listForPoi({ poiId: poi.id })).toHaveLength(0)
	})

	// The field outbox resends a self-assign whose outcome an app kill
	// left unknown; a client-fixed id must make that resend a no-op, not a second dispatch —
	// the guarantee poi.create already gives (see the describe above).
	describe('client-supplied id makes a resend idempotent', () => {
		it('returns the same dispatch instead of creating a second one', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			const id = generateId()

			const first = await caller.poiAssignment.assign({ id, poiId: poi.id, assetId: asset.id })
			expect(first.id).toBe(id)

			const replay = await caller.poiAssignment.assign({ id, poiId: poi.id, assetId: asset.id })
			expect(replay).toEqual(first)

			// The replay must not have gone through the "close the current dispatch" step a
			// second time — exactly one active dispatch for this Asset, not zero.
			const active = await caller.poiAssignment.listForPoi({ poiId: poi.id })
			expect(active.map((row) => row.assetId)).toEqual([asset.id])
		})

		it('refuses an id that belongs to another Operation’s POI Assignment', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation: operationA, asset: assetA } = await createOperationWithAssetAs(ctx, org.id)
			const { operation: operationB, asset: assetB } = await createOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poiA = await caller.poi.create({
				operationId: operationA.id,
				name: 'Poste A',
				poiTypeId: await defaultPoiTypeId(ctx, operationA.id),
				lat: 48.85,
				lon: 2.35,
			})
			const poiB = await caller.poi.create({
				operationId: operationB.id,
				name: 'Poste B',
				poiTypeId: await defaultPoiTypeId(ctx, operationB.id),
				lat: 48.85,
				lon: 2.35,
			})
			const id = generateId()
			await caller.poiAssignment.assign({ id, poiId: poiA.id, assetId: assetA.id })

			await expect(
				caller.poiAssignment.assign({ id, poiId: poiB.id, assetId: assetB.id }),
			).rejects.toMatchObject({ code: 'CONFLICT' })
		})
	})

	it('rejects assign/unassign from a Member (Operation-Role gate, not Org-Role)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const memberCaller = createCaller(memberCtx)

		await expect(
			memberCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await expect(memberCaller.poiAssignment.unassign({ id: dispatch.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	// The read-scoping floor: `listRoutes`, `listForPoi`, and
	// `listActive` used to be readable by any logged-in caller who merely knew
	// an operationId/poiId, no relationship to the Operation required.
	it('listRoutes/listForPoi/listActive reject a caller with no membership on the Operation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const stranger = createCaller(strangerCtx)
		await expect(
			stranger.poiAssignment.listRoutes({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(stranger.poiAssignment.listForPoi({ poiId: poi.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			stranger.poiAssignment.listActive({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it("acknowledge sets acknowledgedAt for the assigned Asset's crew, rejects anyone else", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const { userId: crewUserId, ctx: crewCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: crewUserId,
			assetId: asset.id,
		})
		const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).poiAssignment.acknowledge({ id: dispatch.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(crewCtx).poiAssignment.acknowledge({ id: dispatch.id })
		const [acknowledged] = await adminCaller.poiAssignment.listForPoi({ poiId: poi.id })
		expect(acknowledged?.acknowledgedAt).not.toBeNull()
	})

	it("markArrived sets arrivedAt for the assigned Asset's crew, rejects anyone else", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const { userId: crewUserId, ctx: crewCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: crewUserId,
			assetId: asset.id,
		})
		const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).poiAssignment.markArrived({ id: dispatch.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(crewCtx).poiAssignment.markArrived({ id: dispatch.id })
		// Arrival now also ends the dispatch, so it no longer shows up in
		// `listForPoi` (filtered to `isNull(endedAt)`) — read the raw row instead.
		const [arrived] = await db
			.select()
			.from(poiAssignments)
			.where(eq(poiAssignments.id, dispatch.id))
		expect(arrived?.arrivedAt).not.toBeNull()
		// Independent of acknowledgedAt — arrival can happen without ever
		// tapping "J'ai vu" (the automatic proximity path).
		expect(arrived?.acknowledgedAt).toBeNull()
	})

	describe('markArrived auto-frees the Asset', () => {
		async function setUpArrivable() {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
			const adminCaller = createCaller(adminCtx)
			const poi = await adminCaller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})

			const { userId: crewUserId, ctx: crewCtx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: crewUserId,
				organizationId: org.id,
				role: 'MEMBER',
			})
			await adminCaller.assignment.assign({
				operationId: operation.id,
				userId: crewUserId,
				assetId: asset.id,
			})
			const crewCaller = createCaller(crewCtx)

			// `createOperationWithAssetAs` seeds the Asset already at "Actif" — move it
			// to "En route" first so arrival's auto-transition back to "Actif" is an
			// observable change ("En route" → "Actif"), not a same-value no-op.
			const statuses = await adminCaller.assetStatus.list({ operationId: operation.id })
			const enRouteStatus = statuses.find((s) => s.code === 'en_route')
			const activeStatus = statuses.find((s) => s.code === 'active')
			if (!enRouteStatus || !activeStatus) throw new Error('default statuses not seeded')
			await crewCaller.asset.setMyStatus({ operationId: operation.id, statusId: enRouteStatus.id })

			const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			return { adminCaller, crewCaller, operation, asset, poi, dispatch, activeStatus }
		}

		it('moves the Asset to the "active" status and ends the dispatch', async () => {
			const { crewCaller, adminCaller, operation, asset, poi, dispatch, activeStatus } =
				await setUpArrivable()

			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })

			const [updatedAsset] = await adminCaller.asset.list({ operationId: operation.id })
			expect(updatedAsset?.id).toBe(asset.id)
			expect(updatedAsset?.statusId).toBe(activeStatus.id)

			expect(await adminCaller.poiAssignment.listForPoi({ poiId: poi.id })).toHaveLength(0)
			const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, dispatch.id))
			expect(row?.endedAt).not.toBeNull()
		})

		it('logs a distinct POI_ASSIGNMENT_UNASSIGNED entry alongside POI_ASSIGNMENT_ARRIVED', async () => {
			const { crewCaller, adminCaller, dispatch, operation } = await setUpArrivable()

			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })

			const entries = await adminCaller.logEntry.list({ operationId: operation.id })
			expect(entries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_ARRIVED', targetId: dispatch.id }),
			)
			expect(entries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_UNASSIGNED', targetId: dispatch.id }),
			)
		})

		it('emits both asset.updated (status change) and poiAssignment.arrived realtime events', async () => {
			const { crewCaller, adminCaller, operation, asset, dispatch, activeStatus } =
				await setUpArrivable()

			const subscription = await adminCaller.realtime.subscribe({
				operationId: operation.id,
			})
			const iterator = subscription[Symbol.asyncIterator]()

			// Both events are emitted synchronously, back to back, from this single
			// mutation call (asset.updated first, poiAssignment.arrived second) — same
			// "consume in order, from an IIFE started before the trigger" pattern as
			// `recalculateRoute`'s own two-`poiAssignment.routeUpdated`-events test
			// above, needed here because the subscription's underlying listener only
			// attaches on first `.next()`, so priming both reads before the trigger
			// (not after) is what makes either land at all.
			const events = (async () => {
				const assetUpdated = await nextEventOfType(iterator, 'asset.updated')
				const arrived = await nextEventOfType(iterator, 'poiAssignment.arrived')
				return [assetUpdated, arrived] as const
			})()
			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })
			const [assetUpdated, arrived] = await events

			expect(assetUpdated).toMatchObject({
				type: 'asset.updated',
				id: asset.id,
				statusId: activeStatus.id,
			})
			expect(arrived).toMatchObject({
				type: 'poiAssignment.arrived',
				id: dispatch.id,
				assetName: asset.name,
			})
			await iterator.return?.()
		})

		it("doesn't regress acknowledge — arrival still lands independently of it", async () => {
			const { crewCaller, adminCaller, dispatch } = await setUpArrivable()

			await crewCaller.poiAssignment.acknowledge({ id: dispatch.id })
			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })

			const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, dispatch.id))
			expect(row?.acknowledgedAt).not.toBeNull()
			expect(row?.arrivedAt).not.toBeNull()
			expect(row?.endedAt).not.toBeNull()
		})

		it('is a no-op on a second call — a multi-crew race or retry never re-logs or re-flips status', async () => {
			const { crewCaller, adminCaller, operation, asset, dispatch } = await setUpArrivable()

			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })

			// Simulates a PC operator (or the crew, via `asset.setMyStatus`) changing the
			// Asset's status again after arrival — a second `markArrived` call (a
			// crewmate's own device racing this one, or a client retry) must not clobber
			// it back to "Actif".
			const statuses = await adminCaller.assetStatus.list({ operationId: operation.id })
			const otherStatus = statuses.find((s) => s.code === 'unavailable')
			if (!otherStatus) throw new Error('unavailable status not seeded')
			await crewCaller.asset.setMyStatus({ operationId: operation.id, statusId: otherStatus.id })

			await crewCaller.poiAssignment.markArrived({ id: dispatch.id })

			const [updatedAsset] = await adminCaller.asset.list({ operationId: operation.id })
			expect(updatedAsset?.id).toBe(asset.id)
			expect(updatedAsset?.statusId).toBe(otherStatus.id)

			const entries = await adminCaller.logEntry.list({ operationId: operation.id })
			const arrivedEntries = entries.filter(
				(entry) => entry.code === 'POI_ASSIGNMENT_ARRIVED' && entry.targetId === dispatch.id,
			)
			const unassignedEntries = entries.filter(
				(entry) => entry.code === 'POI_ASSIGNMENT_UNASSIGNED' && entry.targetId === dispatch.id,
			)
			expect(arrivedEntries).toHaveLength(1)
			expect(unassignedEntries).toHaveLength(1)
		})
	})

	it("myCurrent returns null with no active dispatch, then the caller's own Asset's joined dispatch", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste avancé',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
		})

		const { userId: crewUserId, ctx: crewCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		const crewCaller = createCaller(crewCtx)
		expect(await crewCaller.poiAssignment.myCurrent({ operationId: operation.id })).toBeNull()

		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: crewUserId,
			assetId: asset.id,
		})
		expect(await crewCaller.poiAssignment.myCurrent({ operationId: operation.id })).toBeNull()

		await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		const current = await crewCaller.poiAssignment.myCurrent({ operationId: operation.id })
		expect(current?.poiName).toBe('Poste avancé')
		expect(current?.poiTypeId).toBe(poiTypeId)
		expect(current?.lat).toBe(48.85)
		expect(current?.lon).toBe(2.35)
	})

	// No ORS_BASE_URL configured in this test environment (packages/shared/src/routing.ts's
	// env-resolved singleton), so every computation resolves to `unavailable` — the 'ok'
	// path is covered by routing.test.ts's mocked-fetch unit tests instead (§5.4).
	it('assign auto-triggers a route computation, stored append-only in poi_assignment_routes', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const route = await waitForFinalRoute(dispatch.id)
		expect(route.status).toBe('unavailable')
		expect(route.geometry).toBeNull()
		expect(route.activeZoneIds).toEqual([])
	})

	it('avoidPolygons/activeZoneIds snapshot only the Operation’s active interdite Zones', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone interdite',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
		})
		const square = {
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
		}
		const activeInterdite = await caller.zone.create({
			operationId: operation.id,
			name: 'Active interdite',
			type: 'interdite',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		const raisedInterdite = await caller.zone.create({
			operationId: operation.id,
			name: 'Raised interdite',
			type: 'interdite',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		await caller.zone.setStatus({ id: raisedInterdite.id, status: 'levé' })
		await caller.zone.create({
			operationId: operation.id,
			name: 'Active information',
			type: 'information',
			zoneTypeId: zoneType.id,
			geometry: square,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const route = await waitFor(async () => {
			const [row] = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			return row
		})
		expect(route.activeZoneIds).toEqual([activeInterdite.id])
	})

	it('calls the RoutingProvider with the Asset position, POI coordinates, and active interdite Zone geometry as avoidPolygons', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const zoneType = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Zone interdite',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
		})
		const square = {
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
		}
		const activeInterdite = await caller.zone.create({
			operationId: operation.id,
			name: 'Active interdite',
			type: 'interdite',
			zoneTypeId: zoneType.id,
			geometry: square,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
		try {
			await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await waitFor(async () => (routeSpy.mock.calls.length > 0 ? true : undefined))

			expect(routeSpy).toHaveBeenCalledWith({
				profile: expect.any(String),
				from: { lat: 48.8, lon: 2.3 },
				to: { lat: 48.85, lon: 2.35 },
				avoidPolygons: [activeInterdite.geometry],
			})
		} finally {
			routeSpy.mockRestore()
		}
	})

	// An active `dangerous` POI contributes an avoidance circle (radius from the
	// Operation setting) to avoidPolygons, alongside any interdite Zones. The dispatch's
	// own destination POI is excluded (routing *to* it must stay possible), and a
	// non-dangerous POI contributes nothing.
	it('adds an avoidance circle around each active dangerous POI (from the Operation radius), excluding the destination', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)

		// The dispatch destination — also flagged dangerous, to prove it is NOT avoided.
		const destination = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
			dangerous: true,
		})
		const hazard = await caller.poi.create({
			operationId: operation.id,
			name: 'Danger',
			poiTypeId,
			lat: 48.9,
			lon: 2.4,
			dangerous: true,
		})
		// A non-dangerous POI contributes no circle.
		await caller.poi.create({
			operationId: operation.id,
			name: 'Sûr',
			poiTypeId,
			lat: 48.88,
			lon: 2.38,
			dangerous: false,
		})
		await caller.operation.update({ id: operation.id, dangerousPoiAvoidanceRadiusMeters: 50 })
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
		try {
			await caller.poiAssignment.assign({ poiId: destination.id, assetId: asset.id })
			await waitFor(async () => (routeSpy.mock.calls.length > 0 ? true : undefined))

			expect(routeSpy).toHaveBeenCalledWith({
				profile: expect.any(String),
				from: { lat: 48.8, lon: 2.3 },
				to: { lat: 48.85, lon: 2.35 },
				// Only the hazard's circle — the destination (dangerous but the target) and
				// the non-dangerous POI are both absent.
				avoidPolygons: [circlePolygon({ lat: 48.9, lon: 2.4 }, 50)],
			})
		} finally {
			routeSpy.mockRestore()
		}
	})

	// A zero radius disables the feature entirely: no circle, even with a
	// dangerous POI present.
	it('emits no avoidance circle when the Operation radius is 0', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)

		const destination = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
		})
		await caller.poi.create({
			operationId: operation.id,
			name: 'Danger',
			poiTypeId,
			lat: 48.9,
			lon: 2.4,
			dangerous: true,
		})
		await caller.operation.update({ id: operation.id, dangerousPoiAvoidanceRadiusMeters: 0 })
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
		try {
			await caller.poiAssignment.assign({ poiId: destination.id, assetId: asset.id })
			await waitFor(async () => (routeSpy.mock.calls.length > 0 ? true : undefined))

			expect(routeSpy).toHaveBeenCalledWith({
				profile: expect.any(String),
				from: { lat: 48.8, lon: 2.3 },
				to: { lat: 48.85, lon: 2.35 },
				avoidPolygons: [],
			})
		} finally {
			routeSpy.mockRestore()
		}
	})

	// A fixed diagonal route [2.30,48.80]→[2.35,48.85] the obstacles below are
	// placed to cross (around its ~2.325/48.825 midpoint) or miss (far NE).
	const CROSSING_ROUTE = {
		type: 'LineString' as const,
		coordinates: [
			[2.3, 48.8],
			[2.35, 48.85],
		] as [number, number][],
	}
	const crossingZoneSquare = {
		type: 'Polygon' as const,
		coordinates: [
			[
				[2.32, 48.82],
				[2.33, 48.82],
				[2.33, 48.83],
				[2.32, 48.83],
				[2.32, 48.82],
			] as [number, number][],
		],
	}
	const farZoneSquare = {
		type: 'Polygon' as const,
		coordinates: [
			[
				[2.4, 48.9],
				[2.41, 48.9],
				[2.41, 48.91],
				[2.4, 48.91],
				[2.4, 48.9],
			] as [number, number][],
		],
	}

	async function dispatchWithCrossingRoute(
		ctx: Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx'],
	) {
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await waitForTerminalRoute(dispatch.id)
		return { operation, caller, dispatch }
	}

	function countRoutes(poiAssignmentId: string) {
		return db
			.select()
			.from(poiAssignmentRoutes)
			.where(eq(poiAssignmentRoutes.poiAssignmentId, poiAssignmentId))
			.then((rows) => rows.length)
	}

	it('drawing an interdite Zone across an active dispatch route triggers a recompute (via zone.create)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry: CROSSING_ROUTE,
			durationSeconds: 300,
			distanceMeters: 900,
			steps: [],
		})
		try {
			const { operation, caller, dispatch } = await dispatchWithCrossingRoute(ctx)
			const before = await countRoutes(dispatch.id)
			const zoneType = await caller.zoneType.create({
				operationId: operation.id,
				name: 'Interdit',
				strokeColor: '#ef4444',
				strokeStyle: 'dashed',
				strokeWidth: 3,
			})

			await caller.zone.create({
				operationId: operation.id,
				name: 'Barrage',
				type: 'interdite',
				zoneTypeId: zoneType.id,
				geometry: crossingZoneSquare,
			})

			// The recompute is fire-and-forget — poll for the appended rows.
			await waitFor(async () => ((await countRoutes(dispatch.id)) > before ? true : undefined))
		} finally {
			routeSpy.mockRestore()
		}
	})

	it('recomputeAssignmentsCrossingZones recomputes only the assignments whose route crosses the Zone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry: CROSSING_ROUTE,
			durationSeconds: 300,
			distanceMeters: 900,
			steps: [],
		})
		try {
			const { operation, dispatch } = await dispatchWithCrossingRoute(ctx)
			const before = await countRoutes(dispatch.id)

			// A Zone the route does NOT cross → no recompute (deterministic negative via
			// a direct call, same pattern as the deviation tests).
			await recomputeAssignmentsCrossingZones(operation.id, [farZoneSquare])
			expect(await countRoutes(dispatch.id)).toBe(before)

			// A Zone the route DOES cross → recompute appended.
			await recomputeAssignmentsCrossingZones(operation.id, [crossingZoneSquare])
			expect(await countRoutes(dispatch.id)).toBeGreaterThan(before)
		} finally {
			routeSpy.mockRestore()
		}
	})

	it('flagging a mid-route POI dangerous (poi.update) triggers a recompute of the crossing route', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry: CROSSING_ROUTE,
			durationSeconds: 300,
			distanceMeters: 900,
			steps: [],
		})
		try {
			const { operation, caller, dispatch } = await dispatchWithCrossingRoute(ctx)
			// An obstacle POI sitting on the route, created non-dangerous (no trigger yet).
			const obstacle = await caller.poi.create({
				operationId: operation.id,
				name: 'Obstacle',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.825,
				lon: 2.325,
				dangerous: false,
			})
			const before = await countRoutes(dispatch.id)

			// Becomes an obstacle: its exclusion circle (default 10 m) now sits on the
			// route → recompute (via poi.update's recompute trigger).
			await caller.poi.update({ id: obstacle.id, dangerous: true })

			await waitFor(async () => ((await countRoutes(dispatch.id)) > before ? true : undefined))
		} finally {
			routeSpy.mockRestore()
		}
	})

	// distanceMeters is persisted alongside durationSeconds on an 'ok' route,
	// and stays null for a route that never got as far as a real ORS answer.
	it('persists distanceMeters on an ok route, null when the route is unavailable', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		const geometry = {
			type: 'LineString' as const,
			coordinates: [
				[2.3, 48.8],
				[2.35, 48.85],
			] as [number, number][],
		}
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry,
			durationSeconds: 300,
			distanceMeters: 950,
			steps: [],
		})
		try {
			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			const route = await waitForFinalRoute(dispatch.id)
			expect(route.status).toBe('ok')
			expect(route.distanceMeters).toBe(950)
			expect(route.durationSeconds).toBe(300)
		} finally {
			routeSpy.mockRestore()
		}

		const unavailablePoi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste 2',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.86,
			lon: 2.36,
		})
		const secondDispatch = await caller.poiAssignment.assign({
			poiId: unavailablePoi.id,
			assetId: asset.id,
		})
		const secondRoute = await waitForFinalRoute(secondDispatch.id)
		expect(secondRoute.status).toBe('unavailable')
		expect(secondRoute.distanceMeters).toBeNull()
	})

	// The progress bar's fixed reference distance: captured once the Asset's
	// position and the POI's coordinates are both known, independent of whether ORS
	// itself succeeds, and never overwritten by a later recalculation.
})

describe('POI Assignment auto Asset-status transitions', () => {
	async function statusIdByCode(
		caller: ReturnType<typeof createCaller>,
		operationId: string,
		code: string,
	) {
		const statuses = await caller.assetStatus.list({ operationId })
		const s = statuses.find((x) => x.code === code)
		if (!s) throw new Error(`status ${code} not seeded`)
		return s.id
	}
	async function currentStatusCode(
		caller: ReturnType<typeof createCaller>,
		operationId: string,
		assetId: string,
	) {
		const statuses = await caller.assetStatus.list({ operationId })
		const byId = new Map(statuses.map((s) => [s.id, s.code]))
		const [a] = (await caller.asset.list({ operationId })).filter((x) => x.id === assetId)
		return a ? byId.get(a.statusId) : undefined
	}
	async function setStatusByCode(
		caller: ReturnType<typeof createCaller>,
		operationId: string,
		assetId: string,
		code: string,
	) {
		await db
			.update(assets)
			.set({ statusId: await statusIdByCode(caller, operationId, code) })
			.where(eq(assets.id, assetId))
	}

	it('moves an available Moyen to en_route at dispatch (before any acknowledgedAt)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await setStatusByCode(caller, operation.id, asset.id, 'available')
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		// PC door leaves acknowledgedAt null — the transition fired at dispatch, not on ack.
		expect(dispatch.acknowledgedAt).toBeNull()
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('en_route')
	})

	it('moves the Moyen to active on arrival, then a plain unassign frees it to available', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		await setStatusByCode(caller, operation.id, asset.id, 'available')
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		// Arrival → active.
		const arrivable = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('en_route')
		await caller.poiAssignment.markArrived({ id: arrivable.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('active')

		// A fresh dispatch then a plain unassign (no arrival) → available.
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('en_route')
		await caller.poiAssignment.unassign({ id: dispatch.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('available')
	})

	it('does not override a sticky unavailable/out_of_service Moyen on an auto event', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		// Dispatch onto a paused Moyen: the en_route auto transition is suppressed.
		await setStatusByCode(caller, operation.id, asset.id, 'unavailable')
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('unavailable')

		// A residual arrival must not overwrite it either.
		await caller.poiAssignment.markArrived({ id: dispatch.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('unavailable')

		// out_of_service is equally sticky through unassign.
		const dispatch2 = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await setStatusByCode(caller, operation.id, asset.id, 'out_of_service')
		await caller.poiAssignment.unassign({ id: dispatch2.id })
		expect(await currentStatusCode(caller, operation.id, asset.id)).toBe('out_of_service')
	})
})
