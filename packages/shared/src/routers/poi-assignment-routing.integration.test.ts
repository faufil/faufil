import {
	and,
	assetPositionHistory,
	assetStatusDefinitions,
	assets,
	assignments,
	count,
	db,
	eq,
	logEntries,
	operationMembers,
	poiAssignmentRoutes,
	poiAssignments,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import { insertRawPosition } from '../testing/raw-position'
import {
	createCaller,
	createOrganizationAs,
	defaultPoiTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
	waitForFinalRoute,
	waitForTerminalRoute,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

import {
	recheckPoiAssignmentForDispatchedAssetDeviation,
	recheckPoiAssignmentsForMovedTarget,
} from '../poi-assignment-routing'
import { recomputeAssetPosition } from '../realtime'
import { routingProvider } from '../routing'
import { hashTrackerSecret } from '../tracker-secret'

afterAll(async () => {
	await pool.end()
})

describe('poiAssignment router', () => {
	describe('initialDistanceMeters', () => {
		it('is captured at assign time when the Asset position is already known, even if the route is unavailable', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			// ~111km north (1° latitude) — a round, easy-to-verify reference distance.
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 47.85,
				lon: 2.35,
			})

			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			const stored = await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignments)
					.where(eq(poiAssignments.id, dispatch.id))
				return row?.initialDistanceMeters != null ? row : undefined
			})
			expect(stored.initialDistanceMeters).toBeGreaterThan(110_000)
			expect(stored.initialDistanceMeters).toBeLessThan(112_000)
		})

		it('stays null when the position is unknown at assign time, then is captured on the first recalculation once a position exists — and never overwritten after', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})

			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignmentRoutes)
					.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
				return row
			})
			const [afterAssign] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(afterAssign?.initialDistanceMeters).toBeNull()

			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 47.85,
				lon: 2.35,
			})
			await caller.poiAssignment.recalculateRoute({ id: dispatch.id })
			const [afterFirstRecalculate] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(afterFirstRecalculate?.initialDistanceMeters).toBeGreaterThan(110_000)
			expect(afterFirstRecalculate?.initialDistanceMeters).toBeLessThan(112_000)

			// A very different position on a later recalculation must not move the
			// already-captured reference distance.
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 48.84,
				lon: 2.34,
			})
			await caller.poiAssignment.recalculateRoute({ id: dispatch.id })
			const [afterSecondRecalculate] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(afterSecondRecalculate?.initialDistanceMeters).toBe(
				afterFirstRecalculate?.initialDistanceMeters,
			)
		})
	})

	it('recalculateRoute inserts a new row without touching previous ones', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		// The terminal row this test tracks as "the assign's own final row".
		const first = await waitForFinalRoute(dispatch.id)

		const second = await caller.poiAssignment.recalculateRoute({ id: dispatch.id })

		expect(second.id).not.toBe(first.id)
		const allRoutes = await db
			.select()
			.from(poiAssignmentRoutes)
			.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
		// Each (re)computation appends two rows now: a transient `computing`
		// placeholder ahead of the RoutingProvider call, then the final result — so
		// `assign` + `recalculateRoute` append 4 rows total, not 2. What "append-only,
		// never touching previous ones" actually asserts is that every row from both
		// calls is still present and neither final row overwrote the other.
		expect(allRoutes).toHaveLength(4)
		expect(allRoutes.map((row) => row.id)).toEqual(expect.arrayContaining([first.id, second.id]))
	})

	it('rejects recalculateRoute from a Member (Operation-Role gate, not Org-Role)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).poiAssignment.recalculateRoute({ id: dispatch.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The auto-recalculate-on-deviation trigger runs from App Terrain,
	// where the dispatched Asset's own crew typically only holds the Member
	// Operation Role (§2.3.4's "Field member" nickname) — same crew-membership
	// authorization precedent as acknowledge/markArrived, not an Operation-Role
	// gate.
	it("allows recalculateRoute from the dispatched Asset's own crew, even at Member Operation Role", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await waitFor(async () => {
			const [row] = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			return row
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

		const recalculated = await createCaller(crewCtx).poiAssignment.recalculateRoute({
			id: dispatch.id,
		})
		expect(recalculated.poiAssignmentId).toBe(dispatch.id)
	})

	it('listRoutes returns only the most recent route per active dispatch, in the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await waitFor(async () => {
			const [row] = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			return row
		})
		const recalculated = await caller.poiAssignment.recalculateRoute({ id: dispatch.id })

		const routes = await caller.poiAssignment.listRoutes({ operationId: operation.id })
		expect(routes).toHaveLength(1)
		expect(routes[0]?.id).toBe(recalculated.id)
		expect(routes[0]?.poiAssignmentId).toBe(dispatch.id)
	})

	it('listRoutes omits routes for an ended (unassigned) dispatch', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})

		const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		await waitFor(async () => {
			const [row] = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			return row
		})
		await caller.poiAssignment.unassign({ id: dispatch.id })

		const routes = await caller.poiAssignment.listRoutes({ operationId: operation.id })
		expect(routes).toHaveLength(0)
	})

	// A dispatch to a moving target Asset instead of a fixed POI.
	it('assign resolves the destination from a target Asset (not a POI)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: dispatchedAsset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const targetAsset = await caller.asset.create({
			name: 'Target Asset',
			assetTypeId: dispatchedAsset.assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId: dispatchedAsset.statusId,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: dispatchedAsset.id,
			lat: 48.8,
			lon: 2.3,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: targetAsset.id,
			lat: 48.85,
			lon: 2.35,
		})

		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({ status: 'unavailable' })
		try {
			const dispatch = await caller.poiAssignment.assign({
				targetAssetId: targetAsset.id,
				assetId: dispatchedAsset.id,
			})
			await waitFor(async () => (routeSpy.mock.calls.length > 0 ? true : undefined))

			expect(dispatch.poiId).toBeNull()
			expect(dispatch.targetAssetId).toBe(targetAsset.id)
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

	it('assign rejects an Asset dispatched to itself as a target', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		await expect(
			caller.poiAssignment.assign({ targetAssetId: asset.id, assetId: asset.id }),
		).rejects.toThrow()
	})

	// The deviation-triggered recompute: below the 250m threshold the last
	// route stands; above it, a fresh one is appended and pushed live.
	it('recheckPoiAssignmentsForMovedTarget recomputes only once the target deviates >250m', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: dispatchedAsset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const targetAsset = await caller.asset.create({
			name: 'Target Asset',
			assetTypeId: dispatchedAsset.assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId: dispatchedAsset.statusId,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: dispatchedAsset.id,
			lat: 48.8,
			lon: 2.3,
		})
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: targetAsset.id })
		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})
		await waitFor(async () => {
			const rows = await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, targetAsset.id))
			return rows.length > 0 ? rows : undefined
		})

		const initialGeometry = {
			type: 'LineString' as const,
			coordinates: [
				[2.3, 48.8],
				[2.35, 48.85],
			] as [number, number][],
		}
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValueOnce({
			status: 'ok',
			geometry: initialGeometry,
			durationSeconds: 300,
			distanceMeters: 950,
			steps: [],
		})
		try {
			const dispatch = await caller.poiAssignment.assign({
				targetAssetId: targetAsset.id,
				assetId: dispatchedAsset.id,
			})
			// Wait past the `computing` row so the ORS call below has definitely
			// already happened by the time we assert on it.
			await waitForTerminalRoute(dispatch.id)
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// ~13m from the target's position baked into the route above — well under
			// the 250m threshold, so this is a deliberate direct call (not a full
			// report()→MQTT roundtrip) to assert a *negative* deterministically,
			// rather than polling for something that shouldn't happen.
			await recheckPoiAssignmentsForMovedTarget(targetAsset.id, { lat: 48.8501, lon: 2.3501 })
			const routesAfterSmallMove = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			// 2, not 1: `assign`'s own single computation already appends a
			// `computing` row alongside its final one. No new rows past that pair,
			// since the small move stayed under the 250m threshold.
			expect(routesAfterSmallMove).toHaveLength(2)
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// ~400m away — over the threshold. Goes through the real report()→MQTT→
			// recompute pipeline (not a direct call, unlike above) to also prove
			// `realtime.ts`'s wiring into this function as well as its own logic.
			const movedGeometry = {
				type: 'LineString' as const,
				coordinates: [
					[2.3, 48.8],
					[2.353, 48.853],
				] as [number, number][],
			}
			routeSpy.mockResolvedValueOnce({
				status: 'ok',
				geometry: movedGeometry,
				durationSeconds: 250,
				distanceMeters: 700,
				steps: [],
			})

			const subscription = await caller.realtime.subscribe({ operationId: operation.id })
			const iterator = subscription[Symbol.asyncIterator]()
			// A real recompute now emits `poiAssignment.routeUpdated` twice:
			// the transient `computing` row first, then the final result. Both
			// listeners are set up before triggering, same "prepare before trigger"
			// ordering as every other event-based test here.
			const routeUpdatedEvents = (async () => {
				const computing = await nextEventOfType(iterator, 'poiAssignment.routeUpdated')
				const final = await nextEventOfType(iterator, 'poiAssignment.routeUpdated')
				return [computing, final] as const
			})()

			await caller.position.report({
				operationId: operation.id,
				lat: 48.853,
				lon: 2.353,
				accuracy: 10,
				capturedAt: new Date(),
			})

			const [computingEvent, event] = await routeUpdatedEvents
			await iterator.return?.()

			expect(computingEvent).toMatchObject({
				type: 'poiAssignment.routeUpdated',
				poiAssignmentId: dispatch.id,
				operationId: operation.id,
				status: 'computing',
			})
			expect(event).toMatchObject({
				type: 'poiAssignment.routeUpdated',
				poiAssignmentId: dispatch.id,
				operationId: operation.id,
				status: 'ok',
			})
			expect(routeSpy).toHaveBeenCalledTimes(2)

			// At least 4 (the assign's own computing+ok pair, plus a second
			// computing+ok pair from the >250m-triggered recompute), not exactly:
			// this step goes through the real report()→MQTT pipeline, which — unlike
			// every other assertion in this test — is genuinely shared infrastructure
			// (the dev MQTT broker/Postgres), so another locally-running `apps/api`
			// instance subscribed to the same broker can independently react to this
			// same position report and append its own row. `routeSpy`, `computingEvent`,
			// and `event` above are all in-process and unaffected by that, and already
			// pin down this function's own behavior precisely; this is a loose sanity
			// check on top; not the primary assertion.
			const routesAfterBigMove = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			expect(routesAfterBigMove.length).toBeGreaterThanOrEqual(4)

			// A documented flake (see repo memory / the loose bound above): the
			// broker can redeliver this publish, firing one more fire-and-forget
			// recompute cycle after the assertions above already passed. Left
			// undrained, that straggler calls `routingProvider.route()` *after*
			// this test tears its spy down, landing on whichever spy the next
			// test happens to have installed by then and inflating an unrelated
			// exact-count assertion there. Give it a bounded moment to land here,
			// where an extra call is harmless — best-effort, never fails the test.
			let lastCallCount = routeSpy.mock.calls.length
			const drainDeadline = Date.now() + 1500
			while (Date.now() < drainDeadline) {
				await new Promise((resolve) => setTimeout(resolve, 300))
				const callCount = routeSpy.mock.calls.length
				if (callCount === lastCallCount) break
				lastCallCount = callCount
			}
		} finally {
			routeSpy.mockRestore()
		}
	})

	describe('unconditional recompute on a deliberate destination edit', () => {
		it('poi.update recomputes every active dispatch to it, but only when lat/lon actually changed — not on a name/dangerous-only edit', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			// A known Asset position, so `computeAndStorePoiAssignmentRoute` actually
			// calls the RoutingProvider (mocked below) rather than short-circuiting to
			// `unavailable` without ever calling it.
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: asset.id,
				lat: 48.8,
				lon: 2.3,
			})

			const routeSpy = vi
				.spyOn(routingProvider, 'route')
				.mockResolvedValue({ status: 'unavailable' })
			try {
				const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
				await waitForTerminalRoute(dispatch.id)
				expect(routeSpy).toHaveBeenCalledTimes(1)

				// A name-only edit — no coordinates touched. The lat/lon-changed guard
				// is checked synchronously before ever firing the (otherwise
				// fire-and-forget) recompute, so there's nothing async to wait out
				// here — by the time `update` resolves, it either fired or didn't.
				await caller.poi.update({ id: poi.id, name: 'Poste (renommé)' })
				expect(routeSpy).toHaveBeenCalledTimes(1)
				const routesAfterRename = await db
					.select()
					.from(poiAssignmentRoutes)
					.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
				expect(routesAfterRename).toHaveLength(2)

				// A coordinate edit — ~11m, deliberately tiny — still recomputes: no
				// distance threshold applies to a deliberate edit, unlike the GPS-driven
				// 250m/75m checks elsewhere in this file.
				await caller.poi.update({ id: poi.id, lat: 48.8501 })
				const routesAfterMove = await waitFor(async () => {
					const rows = await db
						.select()
						.from(poiAssignmentRoutes)
						.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
					return rows.length >= 4 ? rows : undefined
				})
				expect(routesAfterMove).toHaveLength(4)
				expect(routeSpy).toHaveBeenCalledTimes(2)
			} finally {
				routeSpy.mockRestore()
			}
		})

		it('position.setManualPosition recomputes every active targetAssetId dispatch pointed at it, even for a tiny move well under the GPS-pipeline 250m threshold', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset: dispatchedAsset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const targetAsset = await caller.asset.create({
				name: 'Target Asset',
				assetTypeId: dispatchedAsset.assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: dispatchedAsset.statusId,
			})
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: dispatchedAsset.id,
				lat: 48.8,
				lon: 2.3,
			})
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: targetAsset.id,
				lat: 48.85,
				lon: 2.35,
			})

			const routeSpy = vi
				.spyOn(routingProvider, 'route')
				.mockResolvedValue({ status: 'unavailable' })
			try {
				const dispatch = await caller.poiAssignment.assign({
					targetAssetId: targetAsset.id,
					assetId: dispatchedAsset.id,
				})
				await waitForTerminalRoute(dispatch.id)
				expect(routeSpy).toHaveBeenCalledTimes(1)

				// ~11m — well under the 250m GPS-pipeline threshold
				// (`recheckPoiAssignmentsForMovedTarget`'s own test above confirms that
				// same distance is a no-op there). A manual placement has no such
				// threshold: it's a deliberate action, not GPS noise to filter.
				await caller.position.setManualPosition({
					operationId: operation.id,
					assetId: targetAsset.id,
					lat: 48.8501,
					lon: 2.35,
				})
				const routesAfterMove = await waitFor(async () => {
					const rows = await db
						.select()
						.from(poiAssignmentRoutes)
						.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
					return rows.length >= 4 ? rows : undefined
				})
				expect(routesAfterMove).toHaveLength(4)
				expect(routeSpy).toHaveBeenCalledTimes(2)
			} finally {
				routeSpy.mockRestore()
			}
		})

		// The dispatched-side mirror of the target test above: moving the
		// Asset that is *itself* the dispatched side of an active assignment recomputes its
		// own route unconditionally (no 75m threshold, no cooldown — those only gate the
		// GPS-pipeline deviation check).
		it('position.setManualPosition recomputes the dispatched Asset’s own route when it is manually moved, unconditionally', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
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

			const routeSpy = vi
				.spyOn(routingProvider, 'route')
				.mockResolvedValue({ status: 'unavailable' })
			try {
				const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
				await waitForTerminalRoute(dispatch.id)
				expect(routeSpy).toHaveBeenCalledTimes(1)

				// A tiny manual move of the *dispatched* Asset itself (~5m) — no GPS
				// threshold applies to a deliberate placement.
				await caller.position.setManualPosition({
					operationId: operation.id,
					assetId: asset.id,
					lat: 48.80005,
					lon: 2.3,
				})
				const routesAfterMove = await waitFor(async () => {
					const rows = await db
						.select()
						.from(poiAssignmentRoutes)
						.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
					return rows.length >= 4 ? rows : undefined
				})
				expect(routesAfterMove).toHaveLength(4)
				expect(routeSpy).toHaveBeenCalledTimes(2)
				// The recompute re-read the Asset's new position as the route's start.
				expect(routeSpy).toHaveBeenLastCalledWith(
					expect.objectContaining({
						from: { lat: 48.80005, lon: 2.3 },
						to: { lat: 48.85, lon: 2.35 },
					}),
				)
			} finally {
				routeSpy.mockRestore()
			}
		})

		// AC — an Asset can be simultaneously the dispatched side of one assignment
		// and the target of another; a single manual move must recompute BOTH its own
		// route (dispatched trigger) and every dispatch pointed at it (target trigger),
		// the two firing independently.
		it('position.setManualPosition recomputes both the moved Asset’s own route and any dispatch targeting it', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset: middleAsset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			// A chaser dispatched *at* middleAsset (middleAsset is its target), and
			// middleAsset itself dispatched to a POI.
			const chaser = await caller.asset.create({
				name: 'Chaser',
				assetTypeId: middleAsset.assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: middleAsset.statusId,
			})
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: middleAsset.id,
				lat: 48.8,
				lon: 2.3,
			})
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: chaser.id,
				lat: 48.7,
				lon: 2.2,
			})

			const routeSpy = vi
				.spyOn(routingProvider, 'route')
				.mockResolvedValue({ status: 'unavailable' })
			try {
				const ownDispatch = await caller.poiAssignment.assign({
					poiId: poi.id,
					assetId: middleAsset.id,
				})
				const chaserDispatch = await caller.poiAssignment.assign({
					targetAssetId: middleAsset.id,
					assetId: chaser.id,
				})
				await waitForTerminalRoute(ownDispatch.id)
				await waitForTerminalRoute(chaserDispatch.id)

				// One manual move of middleAsset must grow BOTH assignments' route history.
				await caller.position.setManualPosition({
					operationId: operation.id,
					assetId: middleAsset.id,
					lat: 48.80005,
					lon: 2.3,
				})
				const ownRoutes = await waitFor(async () => {
					const rows = await db
						.select()
						.from(poiAssignmentRoutes)
						.where(eq(poiAssignmentRoutes.poiAssignmentId, ownDispatch.id))
					return rows.length >= 4 ? rows : undefined
				})
				const chaserRoutes = await waitFor(async () => {
					const rows = await db
						.select()
						.from(poiAssignmentRoutes)
						.where(eq(poiAssignmentRoutes.poiAssignmentId, chaserDispatch.id))
					return rows.length >= 4 ? rows : undefined
				})
				expect(ownRoutes).toHaveLength(4)
				expect(chaserRoutes).toHaveLength(4)
			} finally {
				routeSpy.mockRestore()
			}
		})
	})

	// The mirror of `recheckPoiAssignmentsForMovedTarget` above:
	// deviation of the *dispatched* Asset from its own route, not the
	// destination moving. Direct calls (not the full report()→MQTT roundtrip),
	// same "deterministic negative assertion" precedent as the 250m test.
	it('recheckPoiAssignmentForDispatchedAssetDeviation recomputes past 75m, does not under it, and is cooldown-gated', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.3, // meridian line below, for an easy-to-reason-about perpendicular offset
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		// A straight line along the meridian lon=2.3 — a position at the same
		// latitude as the midpoint but a different longitude sits perpendicular to
		// it, so the deviation distance is trivial to reason about.
		const geometry = {
			type: 'LineString' as const,
			coordinates: [
				[2.3, 48.8],
				[2.3, 48.85],
			] as [number, number][],
		}
		const routeSpy = vi.spyOn(routingProvider, 'route').mockResolvedValue({
			status: 'ok',
			geometry,
			durationSeconds: 300,
			distanceMeters: 5560,
			steps: [],
		})
		try {
			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await waitForTerminalRoute(dispatch.id)
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// ~30m off the line — under the 75m threshold — no recompute.
			await recheckPoiAssignmentForDispatchedAssetDeviation(asset.id, { lat: 48.825, lon: 2.3004 })
			const routesWithinThreshold = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			expect(routesWithinThreshold).toHaveLength(2)
			expect(routeSpy).toHaveBeenCalledTimes(1)

			// ~100m off the line — past the threshold — recomputes.
			await recheckPoiAssignmentForDispatchedAssetDeviation(asset.id, { lat: 48.825, lon: 2.3014 })
			const routesPastThreshold = await waitFor(async () => {
				const rows = await db
					.select()
					.from(poiAssignmentRoutes)
					.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
				return rows.length >= 4 ? rows : undefined
			})
			expect(routesPastThreshold).toHaveLength(4)
			expect(routeSpy).toHaveBeenCalledTimes(2)

			// Immediately past the threshold again — the 30s cooldown suppresses a
			// second recomputation right away (the "no burst" requirement carried
			// over from the client-only check this supersedes).
			await recheckPoiAssignmentForDispatchedAssetDeviation(asset.id, { lat: 48.825, lon: 2.3015 })
			const routesDuringCooldown = await db
				.select()
				.from(poiAssignmentRoutes)
				.where(eq(poiAssignmentRoutes.poiAssignmentId, dispatch.id))
			expect(routesDuringCooldown).toHaveLength(4)
			expect(routeSpy).toHaveBeenCalledTimes(2)
		} finally {
			routeSpy.mockRestore()
		}
	})

	describe('field self-assignment', () => {
		async function setUpMember(role: 'MEMBER' | 'OBSERVER' | 'ACTEUR' = 'MEMBER') {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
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
				role,
			})
			await adminCaller.assignment.assign({
				operationId: operation.id,
				userId: memberUserId,
				assetId: asset.id,
			})

			return { adminCaller, org, operation, asset, poi, memberCtx, memberUserId }
		}

		// A second Asset in the same Operation/Organization the Member is never
		// assigned to (reuses `asset`'s own assetTypeId/statusId — same
		// `caller.asset.create` shape the "does not enforce exclusivity" test
		// above already uses for a second Asset).
		async function createOtherAsset(
			adminCaller: ReturnType<typeof createCaller>,
			org: { id: string },
			operation: { id: string },
			asset: { assetTypeId: string; statusId: string },
		) {
			return adminCaller.asset.create({
				name: 'Autre moyen',
				assetTypeId: asset.assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: asset.statusId,
			})
		}

		it('allows a Member to self-assign their own current Asset by default, pre-filling acknowledgedAt = startedAt', async () => {
			const { asset, poi, memberCtx } = await setUpMember()

			const dispatch = await createCaller(memberCtx).poiAssignment.assign({
				poiId: poi.id,
				assetId: asset.id,
			})
			expect(dispatch.acknowledgedAt).not.toBeNull()
			expect(dispatch.acknowledgedAt).toEqual(dispatch.startedAt)
		})

		// An ACTEUR self-assigns their own current Asset exactly like a Membre.
		it('allows an ACTEUR to self-assign their own current Asset, same as a Membre', async () => {
			const { asset, poi, memberCtx } = await setUpMember('ACTEUR')

			const dispatch = await createCaller(memberCtx).poiAssignment.assign({
				poiId: poi.id,
				assetId: asset.id,
			})
			expect(dispatch.acknowledgedAt).not.toBeNull()
			expect(dispatch.acknowledgedAt).toEqual(dispatch.startedAt)
		})

		it('rejects self-assign from a Member when fieldPoiSelfAssignmentEnabled is disabled', async () => {
			const { adminCaller, operation, asset, poi, memberCtx } = await setUpMember()
			await adminCaller.operation.update({ id: operation.id, fieldPoiSelfAssignmentEnabled: false })

			await expect(
				createCaller(memberCtx).poiAssignment.assign({ poiId: poi.id, assetId: asset.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('rejects self-assign from an Observateur regardless of the toggle', async () => {
			const { asset, poi, memberCtx } = await setUpMember('OBSERVER')

			await expect(
				createCaller(memberCtx).poiAssignment.assign({ poiId: poi.id, assetId: asset.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it("rejects unassign from an Observateur even when they're crew of the assigned Asset (Membre is the floor)", async () => {
			const {
				adminCaller,
				operation,
				asset,
				poi,
				memberCtx: observerCtx,
			} = await setUpMember('OBSERVER')

			const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await expect(
				createCaller(observerCtx).poiAssignment.unassign({ id: dispatch.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })

			// Sanity: the Operation/Asset/dispatch are otherwise valid — Admin can
			// still unassign it, confirming the rejection above is specific to the
			// Observateur's role, not some other setup issue.
			await adminCaller.poiAssignment.unassign({ id: dispatch.id })
		})

		it("rejects self-assign when the target Asset isn't the caller's own crew", async () => {
			const { adminCaller, org, operation, asset, poi, memberCtx } = await setUpMember()
			const otherAsset = await createOtherAsset(adminCaller, org, operation, asset)

			await expect(
				createCaller(memberCtx).poiAssignment.assign({ poiId: poi.id, assetId: otherAsset.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it("lets a self-assigned Member unassign their own dispatch, but not another Asset's without Admin/Éditeur", async () => {
			const { adminCaller, org, operation, asset, poi, memberCtx } = await setUpMember()
			const memberCaller = createCaller(memberCtx)

			const dispatch = await memberCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			await memberCaller.poiAssignment.unassign({ id: dispatch.id })
			expect(await memberCaller.poiAssignment.listForPoi({ poiId: poi.id })).toHaveLength(0)

			// A second, unrelated Asset the Member is never assigned to — its
			// own dispatch falls back to needing Admin/Éditeur to unassign.
			const otherAsset = await createOtherAsset(adminCaller, org, operation, asset)
			const otherDispatch = await adminCaller.poiAssignment.assign({
				poiId: poi.id,
				assetId: otherAsset.id,
			})
			await expect(
				memberCaller.poiAssignment.unassign({ id: otherDispatch.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		})

		it('unassign now emits a realtime event and a Journal entry, for both the PC and self-service doors (non-regression fix)', async () => {
			const { adminCaller, operation, asset, poi, memberCtx } = await setUpMember()
			const memberCaller = createCaller(memberCtx)

			// Self-service door
			const selfDispatch = await memberCaller.poiAssignment.assign({
				poiId: poi.id,
				assetId: asset.id,
			})
			const subscription1 = await memberCaller.realtime.subscribeField({
				operationId: operation.id,
			})
			const iterator1 = subscription1[Symbol.asyncIterator]()
			const nextUnassigned1 = nextEventOfType(iterator1, 'poiAssignment.unassigned')
			await memberCaller.poiAssignment.unassign({ id: selfDispatch.id })
			expect(await nextUnassigned1).toMatchObject({
				type: 'poiAssignment.unassigned',
				id: selfDispatch.id,
			})
			await iterator1.return?.()
			const selfEntries = await adminCaller.logEntry.list({ operationId: operation.id })
			expect(selfEntries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_UNASSIGNED', targetId: selfDispatch.id }),
			)

			// PC door
			const pcDispatch = await adminCaller.poiAssignment.assign({
				poiId: poi.id,
				assetId: asset.id,
			})
			const subscription2 = await adminCaller.realtime.subscribeField({ operationId: operation.id })
			const iterator2 = subscription2[Symbol.asyncIterator]()
			const nextUnassigned2 = nextEventOfType(iterator2, 'poiAssignment.unassigned')
			await adminCaller.poiAssignment.unassign({ id: pcDispatch.id })
			expect(await nextUnassigned2).toMatchObject({
				type: 'poiAssignment.unassigned',
				id: pcDispatch.id,
			})
			await iterator2.return?.()
			const pcEntries = await adminCaller.logEntry.list({ operationId: operation.id })
			expect(pcEntries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_UNASSIGNED', targetId: pcDispatch.id }),
			)
		})

		it('pre-fills acknowledgedAt when an Admin/Éditeur self-assigns their own current Asset', async () => {
			const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
			const poi = await adminCaller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			await adminCaller.assignment.assign({
				operationId: operation.id,
				userId: adminUserId,
				assetId: asset.id,
			})

			const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			expect(dispatch.acknowledgedAt).not.toBeNull()
			expect(dispatch.acknowledgedAt).toEqual(dispatch.startedAt)
		})

		it("leaves acknowledgedAt unset when an Admin/Éditeur dispatches an Asset that isn't their own crew (non-regression)", async () => {
			const { ctx: adminCtx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(adminCtx)
			const adminCaller = createCaller(adminCtx)
			const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
			const poi = await adminCaller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})

			// Classic PC→terrain dispatch: the Admin is never crew of `asset`.
			const dispatch = await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			expect(dispatch.acknowledgedAt).toBeNull()
		})
	})

	// The server itself detects arrival at every
	// position recompute, converging with the manual/client doors on the same
	// `markPoiAssignmentArrived` helper.
	describe('server-side arrival detection at recompute', () => {
		async function seedFakeTracker(operationId: string, assetId: string, secret: string) {
			const id = crypto.randomUUID()
			await db.insert(trackers).values({
				id,
				operationId,
				kind: 'fake',
				label: 'Fake tracker',
				secretHash: hashTrackerSecret(secret),
				assetId,
			})
			return id
		}

		async function dispatchToPoi(
			ctx: Context,
			userId: string,
		): Promise<{
			operation: Awaited<ReturnType<typeof openedOperationWithAssetAs>>['operation']
			asset: Awaited<ReturnType<typeof openedOperationWithAssetAs>>['asset']
			caller: ReturnType<typeof createCaller>
			dispatch: Awaited<ReturnType<ReturnType<typeof createCaller>['poiAssignment']['assign']>>
		}> {
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
			return { operation, asset, caller, dispatch }
		}

		it('does not arrive when the recomputed position stays outside the 50m radius', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const { operation, asset, dispatch } = await dispatchToPoi(ctx, userId)

			// ~220m north of the POI — well outside the 50m arrival radius.
			await insertRawPosition({
				operationId: operation.id,
				assetId: asset.id,
				userId,
				lat: 48.852,
				lon: 2.35,
			})
			await recomputeAssetPosition(asset.id, operation.id, {
				batch: { emitterUserId: userId, emitterTrackerId: null, readings: [] },
			})

			const [afterRecompute] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(afterRecompute?.arrivedAt).toBeNull()
			expect(afterRecompute?.endedAt).toBeNull()
		})

		it('arrives automatically once the recomputed position is within 50m — status, Journal and event', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const { operation, asset, caller, dispatch } = await dispatchToPoi(ctx, userId)

			const subscription = await caller.realtime.subscribeField({ operationId: operation.id })
			const iterator = subscription[Symbol.asyncIterator]()
			const arrivedEvent = nextEventOfType(iterator, 'poiAssignment.arrived')

			// Exactly on the POI's own coordinates — well within the 50m radius.
			await insertRawPosition({
				operationId: operation.id,
				assetId: asset.id,
				userId,
				lat: 48.85,
				lon: 2.35,
			})
			await recomputeAssetPosition(asset.id, operation.id, {
				batch: { emitterUserId: userId, emitterTrackerId: null, readings: [] },
			})

			expect(await arrivedEvent).toMatchObject({ type: 'poiAssignment.arrived', id: dispatch.id })
			await iterator.return?.()

			const [afterArrival] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(afterArrival?.arrivedAt).not.toBeNull()
			expect(afterArrival?.endedAt).not.toBeNull()

			const [updatedAsset] = await db.select().from(assets).where(eq(assets.id, asset.id))
			const [activeStatus] = await db
				.select()
				.from(assetStatusDefinitions)
				.where(
					and(
						eq(assetStatusDefinitions.operationId, operation.id),
						eq(assetStatusDefinitions.code, 'active'),
					),
				)
			expect(updatedAsset?.statusId).toBe(activeStatus?.id)

			const entries = await caller.logEntry.list({ operationId: operation.id })
			expect(entries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_ARRIVED', targetId: dispatch.id }),
			)
			expect(entries).toContainEqual(
				expect.objectContaining({ code: 'POI_ASSIGNMENT_UNASSIGNED', targetId: dispatch.id }),
			)
		})

		it('is idempotent — a second in-radius recompute never re-logs or re-triggers the transition', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const { operation, asset, caller, dispatch } = await dispatchToPoi(ctx, userId)

			await insertRawPosition({
				operationId: operation.id,
				assetId: asset.id,
				userId,
				lat: 48.85,
				lon: 2.35,
			})
			await recomputeAssetPosition(asset.id, operation.id, {
				batch: { emitterUserId: userId, emitterTrackerId: null, readings: [] },
			})
			// The check runs fire-and-forget off the recompute (same precedent as the
			// two `recheckPoiAssignment*` triggers) — poll for it to have landed rather
			// than assuming it's already done once `recomputeAssetPosition` resolves.
			await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignments)
					.where(eq(poiAssignments.id, dispatch.id))
				return row?.endedAt ? row : undefined
			})
			const entriesAfterFirst = await caller.logEntry.list({ operationId: operation.id })
			const arrivedCountAfterFirst = entriesAfterFirst.filter(
				(entry) => entry.code === 'POI_ASSIGNMENT_ARRIVED' && entry.targetId === dispatch.id,
			).length
			expect(arrivedCountAfterFirst).toBe(1)

			// A second reading, still within the radius, on the already-ended dispatch.
			await insertRawPosition({
				operationId: operation.id,
				assetId: asset.id,
				userId,
				lat: 48.8501,
				lon: 2.3501,
			})
			await recomputeAssetPosition(asset.id, operation.id, {
				batch: { emitterUserId: userId, emitterTrackerId: null, readings: [] },
			})

			const entriesAfterSecond = await caller.logEntry.list({ operationId: operation.id })
			const arrivedCountAfterSecond = entriesAfterSecond.filter(
				(entry) => entry.code === 'POI_ASSIGNMENT_ARRIVED' && entry.targetId === dispatch.id,
			).length
			expect(arrivedCountAfterSecond).toBe(1)
		})

		it('attributes the arrival to a null author when the triggering reading is a Tracker/beacon, not a crew member', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			const poi = await caller.poi.create({
				operationId: operation.id,
				name: 'Poste',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				lat: 48.85,
				lon: 2.35,
			})
			const dispatch = await caller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })

			const secret = crypto.randomUUID()
			const trackerId = await seedFakeTracker(operation.id, asset.id, secret)
			await insertRawPosition({
				operationId: operation.id,
				assetId: asset.id,
				trackerId,
				lat: 48.85,
				lon: 2.35,
			})
			await recomputeAssetPosition(asset.id, operation.id, {
				batch: { emitterUserId: null, emitterTrackerId: trackerId, readings: [] },
			})

			const afterArrival = await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignments)
					.where(eq(poiAssignments.id, dispatch.id))
				return row?.endedAt ? row : undefined
			})
			expect(afterArrival?.endedAt).not.toBeNull()

			const arrivedLog = await waitFor(async () => {
				const where = and(
					eq(logEntries.targetId, dispatch.id),
					eq(logEntries.code, 'POI_ASSIGNMENT_ARRIVED'),
				)
				return (await db.select().from(logEntries).where(where))[0]
			})
			expect(arrivedLog.authorId).toBeNull()
		})

		it('detects arrival at a moving targetAssetId destination, not just a fixed POI', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operation, asset: dispatchedAsset } = await openedOperationWithAssetAs(ctx, org.id)
			const caller = createCaller(ctx)
			await caller.assignment.assign({
				operationId: operation.id,
				userId,
				assetId: dispatchedAsset.id,
			})
			const targetAsset = await caller.asset.create({
				name: 'Target Asset',
				assetTypeId: dispatchedAsset.assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: dispatchedAsset.statusId,
			})
			await caller.position.setManualPosition({
				operationId: operation.id,
				assetId: targetAsset.id,
				lat: 48.85,
				lon: 2.35,
			})

			const dispatch = await caller.poiAssignment.assign({
				targetAssetId: targetAsset.id,
				assetId: dispatchedAsset.id,
			})

			// The dispatched Asset's own crew reports right on top of the target.
			await insertRawPosition({
				operationId: operation.id,
				assetId: dispatchedAsset.id,
				userId,
				lat: 48.85,
				lon: 2.35,
			})
			await recomputeAssetPosition(dispatchedAsset.id, operation.id, {
				batch: { emitterUserId: userId, emitterTrackerId: null, readings: [] },
			})

			const afterArrival = await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignments)
					.where(eq(poiAssignments.id, dispatch.id))
				return row?.endedAt ? row : undefined
			})
			expect(afterArrival?.arrivedAt).not.toBeNull()
			expect(afterArrival?.endedAt).not.toBeNull()
		})

		it('never arrives while the Moyen is paused — a paused reading is rejected at ingestion, so nothing is even recomputed', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const { operation, asset, caller, dispatch } = await dispatchToPoi(ctx, userId)

			const statuses = await caller.assetStatus.list({ operationId: operation.id })
			const unavailable = statuses.find((s) => s.code === 'unavailable')
			if (!unavailable) throw new Error('unavailable status not seeded')
			await caller.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

			// Right on top of the POI — would arrive instantly if ingested.
			await caller.position.report({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
			})
			const rawPositions = await db.select().from(positions).where(eq(positions.assetId, asset.id))
			expect(rawPositions).toHaveLength(0)

			const [stillDispatched] = await db
				.select()
				.from(poiAssignments)
				.where(eq(poiAssignments.id, dispatch.id))
			expect(stillDispatched?.arrivedAt).toBeNull()
			expect(stillDispatched?.endedAt).toBeNull()
		})

		it('drives the whole arrival loop end-to-end over MQTT, from position.report alone', async () => {
			const { ctx, userId } = await signUpAndAuthenticate()
			const { operation, asset, caller, dispatch } = await dispatchToPoi(ctx, userId)

			await caller.position.report({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
			})

			const arrived = await waitFor(async () => {
				const [row] = await db
					.select()
					.from(poiAssignments)
					.where(eq(poiAssignments.id, dispatch.id))
				return row?.endedAt ? row : undefined
			}, 8000)
			expect(arrived.arrivedAt).not.toBeNull()

			const [updatedAsset] = await db.select().from(assets).where(eq(assets.id, asset.id))
			const [activeStatus] = await db
				.select()
				.from(assetStatusDefinitions)
				.where(
					and(
						eq(assetStatusDefinitions.operationId, operation.id),
						eq(assetStatusDefinitions.code, 'active'),
					),
				)
			expect(updatedAsset?.statusId).toBe(activeStatus?.id)
		})
	})
})
