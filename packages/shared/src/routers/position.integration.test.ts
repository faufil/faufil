import {
	and,
	assetPositionHistory,
	assetPositions,
	auth,
	count,
	db,
	eq,
	instanceManagers,
	organizationTrackers,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { openOperationAs, openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import type { User } from 'better-auth'
import { recomputeAssetPosition } from '../realtime'
import { hashTrackerSecret } from '../tracker-secret'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

describe('position router', () => {
	// `unavailable` is a real indefinite Pause: a paused Moyen's
	// position stops being ingested/broadcast, and resumes on `available`.
	it('cuts position ingest while unavailable, resumes on available', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((s) => s.code === 'unavailable')
		const available = statuses.find((s) => s.code === 'available')
		if (!unavailable || !available) throw new Error('unavailable/available status not seeded')

		// Paused → the reading is dropped, nothing lands in the raw positions history.
		await caller.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })
		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const whilePaused = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(whilePaused).toHaveLength(0)

		// Resumed → ingestion is back to normal.
		await caller.asset.setMyStatus({ operationId: operation.id, statusId: available.id })
		await caller.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const afterResume = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(afterResume.length).toBeGreaterThan(0)
	})

	it('report rejects a caller with no active Assignment (BAD_REQUEST)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await openedOperationWithAssetAs(ctx, org.id)

		await expect(
			createCaller(ctx).position.report({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('report → asset_positions round trip for a single-crew Asset', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const positioned = await waitFor(async () => {
			const rows = await caller.position.listCurrent({ operationId: operation.id })
			return rows.find((row) => row.assetId === asset.id)
		}, 8000)
		expect(positioned.lat).toBeCloseTo(48.85)
		expect(positioned.lon).toBeCloseTo(2.35)
		expect(positioned.accuracy).toBe(10)
	})

	// Before the bound, a far-future `capturedAt` was accepted and stored,
	// then `recomputeAssetPosition`'s `setWhere: lt(lastCapturedAt, …)` (realtime.ts)
	// made it win every later comparison forever, freezing the Moyen on the map. This
	// proves the rejection happens before insertion, and that a legitimate report
	// right after still updates the Moyen normally — it never gets stuck.
	it('rejects a far-future capturedAt and does not freeze the Moyen', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		await expect(
			caller.position.report({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date('2099-01-01T00:00:00Z'),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })

		// Nothing landed — the rejection happened at the schema boundary, before any insert.
		const afterRejection = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(afterRejection).toHaveLength(0)

		// A legitimate report right after still lands normally — the Moyen was never
		// stuck waiting on the bogus future reading.
		await caller.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: new Date(),
		})
		const positioned = await waitFor(async () => {
			const rows = await caller.position.listCurrent({ operationId: operation.id })
			return rows.find((row) => row.assetId === asset.id)
		}, 8000)
		expect(positioned.lat).toBeCloseTo(48.86)
		expect(positioned.lon).toBeCloseTo(2.36)
	})

	// A non-User Tracker feeds a Moyen through the same
	// insert + MQTT + recompute path as a human report.
	async function seedFakeTracker(operationId: string, assetId: string, secret: string) {
		await db.insert(trackers).values({
			id: crypto.randomUUID(),
			operationId,
			kind: 'fake',
			label: 'Fake tracker',
			secretHash: hashTrackerSecret(secret),
			assetId,
		})
	}

	function trackerCaller(secret: string) {
		return createCaller({ session: null, headers: new Headers({ 'x-tracker-secret': secret }) })
	}

	it('records a tracker-sourced position (trackerId set, userId null) and the recompute keys it onto the crewless Moyen', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const secret = crypto.randomUUID()
		await seedFakeTracker(operation.id, asset.id, secret)

		// No Assignment, no operationId/assetId in the payload — all derived from the tracker.
		await trackerCaller(secret).tracker.report({
			lat: 48.87,
			lon: 2.31,
			accuracy: 8,
			capturedAt: new Date(),
		})

		// The raw reading is tracker-sourced: trackerId set, userId null.
		const [raw] = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(raw?.userId).toBeNull()
		expect(raw?.trackerId).not.toBeNull()

		// The recompute keys on the Asset, not on a User assignment (there is none) —
		// called directly here so the assertion doesn't ride on MQTT delivery timing
		// (the end-to-end MQTT trigger has its own test below).
		await recomputeAssetPosition(asset.id, operation.id)
		const [positioned] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, asset.id))
		expect(positioned?.lat).toBeCloseTo(48.87)
		expect(positioned?.lon).toBeCloseTo(2.31)

		// And it reached the append-only trail (asset_position_history).
		const history = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, asset.id))
		expect(history.length).toBeGreaterThan(0)
	})

	it('the recompute averages a Tracker reading alongside a User reading on the same Moyen', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const secret = crypto.randomUUID()
		await seedFakeTracker(operation.id, asset.id, secret)

		await caller.position.report({
			operationId: operation.id,
			lat: 48.8,
			lon: 2.3,
			accuracy: 10,
			capturedAt: new Date(),
		})
		await trackerCaller(secret).tracker.report({
			lat: 48.9,
			lon: 2.3,
			accuracy: 10,
			capturedAt: new Date(),
		})

		// Equal accuracy → the Asset position is the midpoint of the two sources,
		// proving the recompute keys on the Asset (a Tracker reading contributes
		// alongside the User's), not on `userId` alone. Recompute called directly for a
		// deterministic assertion — both readings are already committed by the awaits above.
		await recomputeAssetPosition(asset.id, operation.id)
		const [positioned] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, asset.id))
		expect(positioned?.lat).toBeCloseTo(48.85)
	})

	it('drives the asset_positions recompute end-to-end over MQTT, like position.report', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const secret = crypto.randomUUID()
		await seedFakeTracker(operation.id, asset.id, secret)

		await trackerCaller(secret).tracker.report({
			lat: 48.72,
			lon: 2.11,
			accuracy: 9,
			capturedAt: new Date(),
		})

		// The MQTT publish → subscribe → recompute path (same trigger as a
		// User report). Generous timeout — MQTT is QoS 0 (the recompute *logic* is
		// asserted deterministically above; this only proves the wiring fires).
		const positioned = await waitFor(async () => {
			const rows = await caller.position.listCurrent({ operationId: operation.id })
			return rows.find((row) => row.assetId === asset.id)
		}, 8000)
		expect(positioned.lat).toBeCloseTo(48.72)
	})

	it('tracker.report rejects an invalid secret with UNAUTHORIZED', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		await seedFakeTracker(operation.id, asset.id, crypto.randomUUID())

		await expect(
			trackerCaller('wrong-secret').tracker.report({
				lat: 48.87,
				lon: 2.31,
				accuracy: 8,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
	})

	it('tracker.report rejects a missing secret with UNAUTHORIZED', async () => {
		await expect(
			createCaller({ session: null }).tracker.report({
				lat: 48.87,
				lon: 2.31,
				accuracy: 8,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
	})

	// Meshtastic injection by nodeId (T2). Seed a registry device + an active
	// binding (a `trackers` row with an `assetId`, secretless — resolved by nodeId).
	async function seedMeshtasticBinding(
		organizationId: string,
		operationId: string,
		assetId: string,
		nodeId: string,
		mode: 'private' | 'public' = 'private',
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
		const bindingId = crypto.randomUUID()
		await db.insert(trackers).values({
			id: bindingId,
			operationId,
			kind: 'meshtastic',
			label: 'Balise binding',
			secretHash: null,
			assetId,
			organizationTrackerId: orgTrackerId,
		})
		return { orgTrackerId, bindingId }
	}

	it('reportByNode resolves nodeId→binding, inserts a tracker-sourced position, and recompute keys it onto the Moyen', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const nodeId = `!${crypto.randomUUID()}`
		const { orgTrackerId, bindingId } = await seedMeshtasticBinding(
			org.id,
			operation.id,
			asset.id,
			nodeId,
		)
		const caller = createCaller(ctx) // the org creator is its ADMIN

		await caller.tracker.reportByNode({
			nodeId,
			lat: 48.9,
			lon: 2.4,
			batteryLevel: 77,
			firmwareVersion: '2.3.1',
			capturedAt: new Date(),
		})

		const [raw] = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(raw?.userId).toBeNull()
		expect(raw?.trackerId).toBe(bindingId)
		expect(raw?.accuracy).toBe(30) // coarse Meshtastic default (no GPS accuracy in the packet)

		await recomputeAssetPosition(asset.id, operation.id)
		const [positioned] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, asset.id))
		expect(positioned?.lat).toBeCloseTo(48.9)
		expect(positioned?.lon).toBeCloseTo(2.4)

		// The registry health mirror was refreshed from the report.
		const [orgTracker] = await db
			.select()
			.from(organizationTrackers)
			.where(eq(organizationTrackers.id, orgTrackerId))
		expect(orgTracker?.lastBatteryLevel).toBe(77)
		expect(orgTracker?.lastFirmwareVersion).toBe('2.3.1')
		expect(orgTracker?.lastSeenAt).not.toBeNull()
	})

	it('reportByNode rejects an unknown nodeId cleanly (NOT_FOUND, not a 500)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await openedOperationWithAssetAs(ctx, org.id)
		await expect(
			createCaller(ctx).tracker.reportByNode({
				nodeId: '!nope',
				lat: 1,
				lon: 1,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('reportByNode rejects a registry device with no active binding (NOT_FOUND)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const nodeId = `!${crypto.randomUUID()}`
		await db.insert(organizationTrackers).values({
			id: crypto.randomUUID(),
			organizationId: org.id,
			kind: 'meshtastic',
			mode: 'public',
			nodeId,
			label: 'x',
		})
		await expect(
			createCaller(ctx).tracker.reportByNode({
				nodeId,
				lat: 1,
				lon: 1,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it("reportByNode won't resolve a nodeId in an org the caller has no Admin/Éditeur role on", async () => {
		const a = await signUpAndAuthenticate()
		const orgA = await createOrganizationAs(a.ctx)
		const { operation, asset } = await openedOperationWithAssetAs(a.ctx, orgA.id)
		const nodeId = `!${crypto.randomUUID()}`
		await seedMeshtasticBinding(orgA.id, operation.id, asset.id, nodeId)
		// A different user with no membership in orgA and not an Instance Manager.
		const b = await signUpAndAuthenticate()
		await expect(
			createCaller(b.ctx).tracker.reportByNode({
				nodeId,
				lat: 1,
				lon: 1,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('reportByNode lets an Instance Manager inject cross-org (the public MQTT daemon path)', async () => {
		const owner = await signUpAndAuthenticate()
		const org = await createOrganizationAs(owner.ctx)
		const { operation, asset } = await openedOperationWithAssetAs(owner.ctx, org.id)
		const nodeId = `!${crypto.randomUUID()}`
		await seedMeshtasticBinding(org.id, operation.id, asset.id, nodeId, 'public')
		// A different user, granted Instance Manager, not a member of the org.
		const im = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: im.userId })

		await createCaller(im.ctx).tracker.reportByNode({
			nodeId,
			lat: 45.1,
			lon: 5.7,
			capturedAt: new Date(),
		})
		const [raw] = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(raw?.trackerId).not.toBeNull()
	})

	it('reportByNodeBatch applies every frame, and rejects the whole batch (pre-apply) on a bad nodeId', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const op1 = await openedOperationWithAssetAs(ctx, org.id)
		const op2 = await openedOperationWithAssetAs(ctx, org.id)
		const node1 = `!${crypto.randomUUID()}`
		const node2 = `!${crypto.randomUUID()}`
		await seedMeshtasticBinding(org.id, op1.operation.id, op1.asset.id, node1)
		await seedMeshtasticBinding(org.id, op2.operation.id, op2.asset.id, node2)
		const caller = createCaller(ctx)

		await caller.tracker.reportByNodeBatch({
			reports: [
				{ nodeId: node1, lat: 48.1, lon: 2.1, capturedAt: new Date() },
				{ nodeId: node2, lat: 48.2, lon: 2.2, capturedAt: new Date() },
			],
		})
		expect(
			(await db.select().from(positions).where(eq(positions.assetId, op1.asset.id))).length,
		).toBe(1)
		expect(
			(await db.select().from(positions).where(eq(positions.assetId, op2.asset.id))).length,
		).toBe(1)

		// A batch carrying an unknown nodeId is rejected before any of it is applied.
		await expect(
			caller.tracker.reportByNodeBatch({
				reports: [
					{ nodeId: node1, lat: 1, lon: 1, capturedAt: new Date() },
					{ nodeId: `!${crypto.randomUUID()}`, lat: 1, lon: 1, capturedAt: new Date() },
				],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		expect(
			(await db.select().from(positions).where(eq(positions.assetId, op1.asset.id))).length,
		).toBe(1)
	})

	// fake-tracker provisioning: TRAINING-gated create/list/delete/spawnFakes.
	async function createTrainingOperationWithAsset(ctx: Context, organizationId: string) {
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Exercice',
			owningOrganizationId: organizationId,
			type: 'TRAINING',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const status = statuses.find((s) => s.code === 'active') ?? statuses[0]
		if (!status) throw new Error('no status seeded')
		const asset = await caller.asset.create({
			name: 'Moyen',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId,
			operationId: operation.id,
			statusId: status.id,
		})
		return { operation, asset }
	}

	it('tracker.create on a TRAINING op returns the clear secret once; only its hash is used for auth', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createTrainingOperationWithAsset(ctx, org.id)
		await openOperationAs(ctx, operation.id)
		const caller = createCaller(ctx)
		const tracker = await caller.tracker.create({
			operationId: operation.id,
			assetId: asset.id,
			label: 'Cible A',
			initialLat: 48.8,
			initialLon: 2.3,
		})
		expect(tracker.secret).toMatch(/.+/)
		expect(tracker.assetId).toBe(asset.id)
		expect(tracker.label).toBe('Cible A')
		expect(tracker.spawnLat).toBeCloseTo(48.8)
		expect(tracker.spawnLon).toBeCloseTo(2.3)

		const [row] = await db.select().from(trackers).where(eq(trackers.id, tracker.id))
		expect(row?.kind).toBe('fake')
		// The stored hash is the hash of the returned clear secret (the report path's auth).
		expect(row?.secretHash).toBe(hashTrackerSecret(tracker.secret))

		// And that secret really authenticates a report (end to end).
		await createCaller({
			session: null,
			headers: new Headers({ 'x-tracker-secret': tracker.secret }),
		}).tracker.report({ lat: 48.81, lon: 2.31, accuracy: 7, capturedAt: new Date() })
		const [raw] = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(raw?.trackerId).toBe(tracker.id)
	})

	it('tracker provisioning is forbidden on a REAL operation (structural gate, no override)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id) // REAL
		const caller = createCaller(ctx)

		await expect(
			caller.tracker.create({
				operationId: operation.id,
				assetId: asset.id,
				initialLat: 48.8,
				initialLon: 2.3,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(caller.tracker.list({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			caller.tracker.spawnFakes({
				operationId: operation.id,
				count: 2,
				centerLat: 48.8,
				centerLon: 2.3,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('tracker.list returns each fake tracker with its secret, assetId and spawn point', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createTrainingOperationWithAsset(ctx, org.id)
		const caller = createCaller(ctx)
		const created = await caller.tracker.create({
			operationId: operation.id,
			assetId: asset.id,
			initialLat: 48.8,
			initialLon: 2.3,
		})

		const list = await caller.tracker.list({ operationId: operation.id })
		expect(list).toHaveLength(1)
		expect(list[0]).toMatchObject({
			id: created.id,
			assetId: asset.id,
			secret: created.secret,
			spawnLat: 48.8,
			spawnLon: 2.3,
		})
	})

	it('tracker.spawnFakes creates N Moyens + N fake trackers scattered within the radius', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Exercice',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})

		const spawned = await caller.tracker.spawnFakes({
			operationId: operation.id,
			count: 3,
			centerLat: 48.8,
			centerLon: 2.3,
			radiusMeters: 500,
		})
		expect(spawned).toHaveLength(3)

		const fakeRows = await db
			.select()
			.from(trackers)
			.where(and(eq(trackers.operationId, operation.id), eq(trackers.kind, 'fake')))
		expect(fakeRows).toHaveLength(3)
		// Each spawned tracker owns a distinct Moyen, scattered near the centre (500m ≈
		// 0.005°, so a generous 0.01° bound proves dispersion without flaking).
		const assetIds = new Set(spawned.map((t) => t.assetId))
		expect(assetIds.size).toBe(3)
		for (const t of spawned) {
			expect(Math.abs((t.spawnLat ?? 99) - 48.8)).toBeLessThan(0.01)
			expect(Math.abs((t.spawnLon ?? 99) - 2.3)).toBeLessThan(0.01)
		}
	})

	it('tracker.delete removes the fake tracker', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createTrainingOperationWithAsset(ctx, org.id)
		const caller = createCaller(ctx)
		const created = await caller.tracker.create({
			operationId: operation.id,
			assetId: asset.id,
			initialLat: 48.8,
			initialLon: 2.3,
		})

		await caller.tracker.delete({ trackerId: created.id })
		const rows = await db.select().from(trackers).where(eq(trackers.id, created.id))
		expect(rows).toHaveLength(0)
	})

	// cross-operation discovery for the permanent daemon: enumerates every TRAINING
	// op's fakes, gated on the Instance Manager role, never a REAL op's (the structural
	// TRAINING gate held one join deep), and carries operationStatus so the
	// daemon can animate only ACTIVE ops.
	it('tracker.listAllTrainingFakes returns every TRAINING op’s fakes (with status) for an Instance Manager', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		// Two TRAINING ops each with a fake — one activated, one left PREPARING.
		const { operation: opActive, asset: assetActive } = await createTrainingOperationWithAsset(
			ctx,
			org.id,
		)
		const fakeActive = await caller.tracker.create({
			operationId: opActive.id,
			assetId: assetActive.id,
			initialLat: 48.8,
			initialLon: 2.3,
		})
		await caller.operation.update({ id: opActive.id, status: 'ACTIVE' })

		const { operation: opPreparing, asset: assetPreparing } =
			await createTrainingOperationWithAsset(ctx, org.id)
		const fakePreparing = await caller.tracker.create({
			operationId: opPreparing.id,
			assetId: assetPreparing.id,
			initialLat: 45.7,
			initialLon: 4.8,
		})

		// Before the grant, even the op's own Admin can't reach this cross-op door.
		await expect(caller.tracker.listAllTrainingFakes()).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await db.insert(instanceManagers).values({ userId })

		const all = await caller.tracker.listAllTrainingFakes()
		const byTracker = new Map(all.map((row) => [row.trackerId, row]))
		expect(byTracker.get(fakeActive.id)).toMatchObject({
			operationId: opActive.id,
			assetId: assetActive.id,
			secret: fakeActive.secret,
			spawnLat: 48.8,
			operationStatus: 'ACTIVE',
		})
		expect(byTracker.get(fakePreparing.id)).toMatchObject({
			operationId: opPreparing.id,
			operationStatus: 'PREPARING',
		})
	})

	// The structural TRAINING gate: a REAL op can hold no fake tracker,
	// and the cross-op discovery never surfaces one for it (defence in depth — the report
	// path is TRAINING-only too, so there is no way to inject into a REAL op).
	it('tracker.listAllTrainingFakes never surfaces a REAL operation', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation: realOp } = await openedOperationWithAssetAs(ctx, org.id) // REAL

		await db.insert(instanceManagers).values({ userId })

		const all = await caller.tracker.listAllTrainingFakes()
		expect(all.some((row) => row.operationId === realOp.id)).toBe(false)
	})
})

describe('position.setManualPosition', () => {
	it('persists a manual placement, then a real report overwrites it wholesale', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const since = new Date()

		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.0,
			lon: 2.0,
		})
		const manual = (await caller.position.listCurrent({ operationId: operation.id })).find(
			(row) => row.assetId === asset.id,
		)
		expect(manual?.accuracy).toBeNull()
		expect(manual?.lat).toBeCloseTo(48.0)
		// A manual placement has no Tracker reading behind it, so
		// heading/speed stay null same as accuracy.
		expect(manual?.heading).toBeNull()
		expect(manual?.speed).toBeNull()

		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		await caller.position.report({
			operationId: operation.id,
			lat: 48.9,
			lon: 2.4,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const reported = await waitFor(async () => {
			const rows = await caller.position.listCurrent({ operationId: operation.id })
			const row = rows.find((r) => r.assetId === asset.id)
			return row && row.accuracy !== null ? row : undefined
		})
		expect(reported.accuracy).toBe(10)
		expect(reported.lat).toBeCloseTo(48.9)

		// The manual point stays in the trail next to the GPS reading that
		// replaced it. The recompute writes that history row unawaited, so wait for it.
		const historyInput = { operationId: operation.id, assetId: asset.id, since, stepMinutes: 0 }
		const history = await waitFor(async () => {
			const result = await caller.position.listHistory(historyInput)
			return result.points.some((p) => Math.abs(p.lat - 48.9) < 1e-6) ? result : undefined
		})
		expect(history.points.some((p) => Math.abs(p.lat - 48.0) < 1e-6)).toBe(true)
	})

	// A manual placement is otherwise structurally trail-less: the
	// exact Asset it exists to cover (no phone at all) would show no movement in the
	// trail or in time-travel replay without this.
	it('adds a point to the trail', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const since = new Date()

		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.0,
			lon: 2.0,
		})
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.1,
			lon: 2.1,
		})

		const history = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since,
			stepMinutes: 0,
		})
		expect(history.points).toHaveLength(2)
		expect(history.points.map((p) => p.lat).sort()).toEqual([48.0, 48.1])
		// A manual placement has no Tracker reading behind it (same as
		// `assetPositions` above) — the history row carries that through too.
		expect(history.points.every((p) => p.heading === null && p.speed === null)).toBe(true)

		// No migration: a manual placement fits the existing columns
		// exactly, unmarked, indistinguishable from any other history row.
		const raw = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, asset.id))
		expect(raw).toHaveLength(2)
	})
})
