import {
	and,
	assetPositionHistory,
	assetPositions,
	count,
	db,
	eq,
	operationMembers,
	pool,
	positions,
	trackers,
} from '@faufil/db'
import { STALE_AFTER_MS, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import type { User } from 'better-auth'
import { insertAndPublishPosition } from '../position-ingest'
import { TRACKER_CONTRIBUTOR_LOOKBACK_MS, mqttClient, recomputeAssetPosition } from '../realtime'

afterAll(async () => {
	await pool.end()
})

describe('asset_position_history capturedAt', () => {
	async function assignedCaller() {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { caller, operation, asset, userId }
	}

	it('stamps the trail row with the GPS instant, not the processing instant', async () => {
		const { caller, operation, asset } = await assignedCaller()
		// An hour old: a fix that sat in the offline queue before being flushed.
		const capturedAt = new Date(Date.now() - 60 * 60 * 1000)

		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt,
		})
		await recomputeAssetPosition(asset.id, operation.id)

		const [row] = await db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, asset.id))
		expect(row?.capturedAt.getTime()).toBe(capturedAt.getTime())
		// And `computedAt` still records when the server dealt with it — the two are an
		// hour apart here, which is exactly the case that used to be indistinguishable.
		if (!row) throw new Error('no history row')
		expect(row.computedAt.getTime() - row.capturedAt.getTime()).toBeGreaterThan(50 * 60 * 1000)
	})

	// The acceptance criterion: a burst of buffered positions covering an hour, delivered
	// in seconds, must still draw the real journey.
	it('returns a faithful trail for a catch-up burst, not just its ends', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const tripStart = Date.now() - 60 * 60 * 1000

		// 40 fixes spread across the hour travelled, all reported now.
		for (let index = 0; index < 40; index++) {
			await caller.position.report({
				operationId: operation.id,
				lat: 48.85 + index / 1000,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(tripStart + (index * 60 * 60 * 1000) / 40),
			})
			await recomputeAssetPosition(asset.id, operation.id)
		}

		const { points: trail } = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since: new Date(tripStart - 60_000),
			stepMinutes: 0,
		})

		// Every point of the journey survives the sampler…
		expect(trail.length).toBeGreaterThanOrEqual(35)
		// …and it spans the real hour rather than collapsing into the flush.
		const first = trail[0]
		const last = trail[trail.length - 1]
		if (!first || !last) throw new Error('empty trail')
		expect(last.capturedAt.getTime() - first.capturedAt.getTime()).toBeGreaterThan(45 * 60 * 1000)
	})

	// The guard added alongside: the recompute is fire-and-forget, so a burst starts many
	// concurrently and nothing orders their completions. An older reading must not drag
	// the live marker backwards.
	it('never moves the current position backwards in GPS time', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const newest = new Date()
		const older = new Date(newest.getTime() - 10 * 60 * 1000)

		await caller.position.report({
			operationId: operation.id,
			lat: 48.9,
			lon: 2.35,
			accuracy: 10,
			capturedAt: newest,
		})
		await recomputeAssetPosition(asset.id, operation.id)

		async function historyCount() {
			const rows = await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, asset.id))
			return rows.length
		}
		const countAfterFirst = await historyCount()

		// A straggler for an EARLIER instant lands afterwards, and is more accurate — so
		// it would win the weighted average outright and drag the marker back.
		await caller.position.report({
			operationId: operation.id,
			lat: 48.8,
			lon: 2.35,
			accuracy: 5,
			capturedAt: older,
		})
		await recomputeAssetPosition(asset.id, operation.id)

		const [current] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, asset.id))
		// The live position still reflects the freshest GPS instant seen. Without the
		// `setWhere` guard, the later-finishing recompute would have overwritten it.
		expect(current?.lastCapturedAt.getTime()).toBe(newest.getTime())

		// …and the trail still grew. Writing history is deliberately NOT conditional on
		// the current-position upsert having changed anything: making it so would hollow
		// out precisely the catch-up bursts that need every point. Compared as a strict
		// increase rather than an exact count, since `position.report` also triggers a
		// recompute over MQTT whose delivery timing is not deterministic here.
		expect(await historyCount()).toBeGreaterThan(countAfterFirst)
	})
})

describe('position.reportBatch', () => {
	// One authorization pass and ONE realtime broadcast for a lot of up to 100 readings.
	// The point of the ticket: the app emits a fix every ~2s, and one unbounded request
	// per fix piled up 100+ concurrent connections on a degraded network — the same
	// OkHttp-pool exhaustion already seen with SSE, which hangs everything else too.
	async function assignedCaller() {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { caller, operation, asset, userId }
	}

	function readingsFrom(start: Date, count: number) {
		return Array.from({ length: count }, (_, index) => ({
			lat: 48.85 + index / 10_000,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(start.getTime() + index * 2000),
		}))
	}

	it('ingests every reading of the lot', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const readings = readingsFrom(new Date(), 10)

		await caller.position.reportBatch({ operationId: operation.id, readings })

		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(10)
	})

	// AC6 — a lot of 100 must produce exactly ONE realtime update, not 100. Each publish
	// triggers an asset_positions recompute plus a fan-out to the App PC, so replaying a
	// backlog used to cost one of each per point to deliver a single useful position.
	//
	// Part 1 — the single publish now carries every reading of the lot (not
	// just the newest), so the recompute it triggers can still write one trail point
	// per reading. "Exactly once" stays about the realtime broadcast/recompute cost,
	// not about how many readings ride along in that one publish.
	it('publishes exactly once for the lot, carrying every reading of it', async () => {
		const { caller, operation } = await assignedCaller()
		const start = new Date()
		const readings = readingsFrom(start, 100)
		const publish = vi.spyOn(mqttClient, 'publishAsync')

		await caller.position.reportBatch({ operationId: operation.id, readings })

		expect(publish).toHaveBeenCalledTimes(1)
		const payload = JSON.parse(String(publish.mock.calls[0][1]))
		expect(payload.readings).toHaveLength(100)
		expect(payload.readings.at(-1).capturedAt).toBe(readings.at(-1)?.capturedAt.toISOString())
		publish.mockRestore()
	})

	// AC7 — idempotence. A client that times out but whose request actually landed
	// re-sends the same lot; the unique index (migration 0061) must absorb it silently,
	// rows AND broadcast alike.
	it('re-sending the same lot adds no row and no second broadcast', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const readings = readingsFrom(new Date(), 5)
		await caller.position.reportBatch({ operationId: operation.id, readings })
		const afterFirst = await db.select().from(positions).where(eq(positions.assetId, asset.id))

		const publish = vi.spyOn(mqttClient, 'publishAsync')
		await caller.position.reportBatch({ operationId: operation.id, readings })

		const afterSecond = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(afterSecond).toHaveLength(afterFirst.length)
		expect(publish).not.toHaveBeenCalled()
		publish.mockRestore()
	})

	it('a lot repeating the same reading inserts it once', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const capturedAt = new Date()
		const reading = { lat: 48.85, lon: 2.35, accuracy: 10, capturedAt }

		await caller.position.reportBatch({
			operationId: operation.id,
			readings: [reading, reading, reading],
		})

		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(1)
	})

	// AC9 — `position.report` stays the contract of already-deployed clients, and the two
	// procedures share one ingest path, so a unit report of an already-batched reading is
	// absorbed the same way.
	it('the unit report still works and dedupes against a batched reading', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const capturedAt = new Date()
		await caller.position.reportBatch({
			operationId: operation.id,
			readings: [{ lat: 48.85, lon: 2.35, accuracy: 10, capturedAt }],
		})

		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt,
		})

		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(1)
	})

	it('rejects a caller with no active Assignment (BAD_REQUEST), once for the whole lot', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await openedOperationWithAssetAs(ctx, org.id)

		await expect(
			createCaller(ctx).position.reportBatch({
				operationId: operation.id,
				readings: readingsFrom(new Date(), 3),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	// Non-regression: a paused Moyen transmits nothing, by the
	// batch path exactly as by the unit one.
	it('drops the whole lot silently while the Moyen is unavailable', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const unavailable = statuses.find((status) => status.code === 'unavailable')
		if (!unavailable) throw new Error('unavailable status not seeded')
		await caller.asset.setMyStatus({ operationId: operation.id, statusId: unavailable.id })

		await caller.position.reportBatch({
			operationId: operation.id,
			readings: readingsFrom(new Date(), 5),
		})

		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(0)
	})

	// non-regression (AC11): the unique index is NULLS DISTINCT, so
	// Tracker-sourced rows (`user_id IS NULL`) never collide — with each other or with a
	// User's readings at the same instant.
	it('leaves the Tracker path untouched: two tracker readings at the same instant both land', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		const capturedAt = new Date()

		await insertAndPublishPosition({
			operationId: operation.id,
			assetId: asset.id,
			userId: null,
			trackerId: null,
			topicSegment: 'tracker-a',
			reading: {
				lat: 1,
				lon: 2,
				accuracy: 5,
				heading: null,
				speed: null,
				batteryLevel: null,
				capturedAt,
			},
		})
		await insertAndPublishPosition({
			operationId: operation.id,
			assetId: asset.id,
			userId: null,
			trackerId: null,
			topicSegment: 'tracker-b',
			reading: {
				lat: 3,
				lon: 4,
				accuracy: 5,
				heading: null,
				speed: null,
				batteryLevel: null,
				capturedAt,
			},
		})

		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored.filter((row) => row.userId === null)).toHaveLength(2)
	})
})

describe('asset_position_history — one row per reading, and no stale contributor', () => {
	async function assignedCaller() {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		return { ctx, org, caller, operation, asset, userId }
	}

	async function historyRowsFor(assetId: string) {
		return db
			.select()
			.from(assetPositionHistory)
			.where(eq(assetPositionHistory.assetId, assetId))
			.orderBy(assetPositionHistory.capturedAt)
	}

	// Part 1 — a batch of N readings must leave N trail points, not one for the whole
	// POST (the original regression). Single-crew Moyen: each point reproduces its
	// own reading exactly, no averaging involved.
	//
	// Readings land straight in `positions` and `recomputeAssetPosition` is called
	// directly with the batch, rather than going through `position.reportBatch`'s own
	// MQTT round trip — same determinism precedent as this file's other direct
	// `recomputeAssetPosition` calls (MQTT delivery timing isn't asserted on here; the
	// wiring itself is covered separately by the "publishes exactly once" test above).
	it('a batch of N readings on a single-crew Moyen writes N history rows, each its own reading', async () => {
		const { operation, asset, userId } = await assignedCaller()
		const start = new Date()
		const readings = [
			{ lat: 48.8, lon: 2.3, accuracy: 10, capturedAt: new Date(start.getTime()) },
			{ lat: 48.81, lon: 2.31, accuracy: 10, capturedAt: new Date(start.getTime() + 2000) },
			{ lat: 48.82, lon: 2.32, accuracy: 10, capturedAt: new Date(start.getTime() + 4000) },
		]
		await db.insert(positions).values(
			readings.map((reading) => ({
				id: generateId(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: reading.lat,
				lon: reading.lon,
				accuracy: reading.accuracy,
				capturedAt: reading.capturedAt,
			})),
		)

		await recomputeAssetPosition(asset.id, operation.id, {
			batch: {
				emitterUserId: userId,
				emitterTrackerId: null,
				readings: readings.map((r) => ({ ...r, heading: null, speed: null })),
			},
		})

		const rows = await historyRowsFor(asset.id)
		expect(rows).toHaveLength(readings.length)
		expect(rows.map((row) => row.lat)).toEqual(readings.map((r) => r.lat))
		expect(rows.map((row) => row.lon)).toEqual(readings.map((r) => r.lon))
		// The GPS instant of each reading, not the batch's newest.
		expect(rows.map((row) => row.capturedAt.getTime())).toEqual(
			readings.map((r) => r.capturedAt.getTime()),
		)
	})

	// Same behavior, but through the real production path: `position.reportBatch` →
	// MQTT publish → the subscriber's `parseReading` (JSON string `capturedAt` back to
	// a `Date`) → `recomputeAssetPosition`. The test above asserts the computation
	// precisely; this one asserts the wiring and wire-format parsing actually carry a
	// real batch across that boundary. Bounded rather than exact on row count — this
	// environment's local MQTT broker/client setup is independently known to
	// occasionally redeliver a publish (reproduced even on unmodified `main`, e.g. the
	// pre-existing "report → recompute appends to assetPositionHistory" test above,
	// which is flaky for the same reason and predates this change); asserting a lower
	// bound plus "every reading landed somewhere" survives that without masking a
	// genuine wiring break (zero rows, or a reading missing/garbled by the JSON
	// round trip, still fails it).
	it('the same, end-to-end through position.reportBatch over MQTT', async () => {
		const { caller, operation, asset } = await assignedCaller()
		const start = new Date()
		const readings = [
			{ lat: 48.7, lon: 2.6, accuracy: 10, capturedAt: new Date(start.getTime()) },
			{ lat: 48.71, lon: 2.61, accuracy: 10, capturedAt: new Date(start.getTime() + 2000) },
			{ lat: 48.72, lon: 2.62, accuracy: 10, capturedAt: new Date(start.getTime() + 4000) },
		]

		await caller.position.reportBatch({ operationId: operation.id, readings })

		const rows = await waitFor(async () => {
			const found = await historyRowsFor(asset.id)
			return found.length >= readings.length ? found : undefined
		})
		for (const reading of readings) {
			expect(
				rows.some(
					(row) =>
						row.lat === reading.lat &&
						row.lon === reading.lon &&
						row.capturedAt.getTime() === reading.capturedAt.getTime(),
				),
			).toBe(true)
		}
	})

	// Part 1/2, multi-crew Moyen: each reading of the batch is judged at its own instant,
	// with the OTHER contributor at its reading nearest in time, here its only
	// one. 27 km apart, the crew is dispersed, so each point is the plain midpoint,
	// computed here from literals rather than by re-running the code under test.
	//
	// Same determinism precedent as the test above: readings land straight in
	// `positions`, `recomputeAssetPosition` is called directly with A's batch.
	it('a multi-crew batch freezes the other contributor across every intermediate point', async () => {
		const { org, caller, operation, asset, userId: userAId } = await assignedCaller()
		const { userId: userBId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: userBId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: userBId,
			assetId: asset.id,
		})

		const t0 = new Date()
		// B's own single, settled reading — the frozen "other contributor".
		await db.insert(positions).values({
			id: generateId(),
			operationId: operation.id,
			userId: userBId,
			assetId: asset.id,
			lat: 48.0,
			lon: 2.0,
			accuracy: 10,
			capturedAt: t0,
		})

		// A's batch — two readings, same accuracy as B's settled one.
		const readingsA = [
			{ lat: 48.2, lon: 2.2, accuracy: 10, capturedAt: new Date(t0.getTime() + 2000) },
			{ lat: 48.4, lon: 2.4, accuracy: 10, capturedAt: new Date(t0.getTime() + 4000) },
		]
		await db.insert(positions).values(
			readingsA.map((reading) => ({
				id: generateId(),
				operationId: operation.id,
				userId: userAId,
				assetId: asset.id,
				lat: reading.lat,
				lon: reading.lon,
				accuracy: reading.accuracy,
				capturedAt: reading.capturedAt,
			})),
		)

		await recomputeAssetPosition(asset.id, operation.id, {
			batch: {
				emitterUserId: userAId,
				emitterTrackerId: null,
				readings: readingsA.map((r) => ({ ...r, heading: null, speed: null })),
			},
		})

		const rows = await historyRowsFor(asset.id)
		expect(rows).toHaveLength(2)
		// Each of A's readings against B's only one: dispersed, so the plain midpoint.
		expect(rows[0]?.lat).toBeCloseTo((48.0 + 48.2) / 2)
		expect(rows[0]?.lon).toBeCloseTo((2.0 + 2.2) / 2)
		expect(rows[0]?.capturedAt.getTime()).toBe(readingsA[0].capturedAt.getTime())
		expect(rows[1]?.lat).toBeCloseTo((48.0 + 48.4) / 2)
		expect(rows[1]?.lon).toBeCloseTo((2.0 + 2.4) / 2)
		expect(rows[1]?.capturedAt.getTime()).toBe(readingsA[1].capturedAt.getTime())
	})

	// A contributor silent for more than STALE_AFTER_MS, whose last reading
	// was with the rest of the crew, follows the group: it no longer counts, however
	// accurate. Being apart would keep its place (crew-position.integration.test.ts).
	async function crewOfTwo() {
		const assigned = await assignedCaller()
		const { userId: otherUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: assigned.operation.id,
			userId: otherUserId,
			organizationId: assigned.org.id,
			role: 'MEMBER',
		})
		await assigned.caller.assignment.assign({
			operationId: assigned.operation.id,
			userId: otherUserId,
			assetId: assigned.asset.id,
		})
		return { ...assigned, otherUserId }
	}

	async function currentPositionOf(assetId: string) {
		const [positioned] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, assetId))
		return positioned
	}

	it('excludes a silent contributor that was with the group, however accurate', async () => {
		const { operation, asset, userId: liveUserId, otherUserId: silentUserId } = await crewOfTwo()
		const now = new Date()
		const silentAt = new Date(now.getTime() - STALE_AFTER_MS - 60_000)
		const reading = { operationId: operation.id, assetId: asset.id }
		await db.insert(positions).values([
			// 55 m from the live one: with the group. Far more accurate: would weigh.
			{
				...reading,
				id: generateId(),
				userId: silentUserId,
				lat: 48.9005,
				lon: 2.4,
				accuracy: 3,
				capturedAt: silentAt,
			},
			{
				...reading,
				id: generateId(),
				userId: liveUserId,
				lat: 48.9,
				lon: 2.4,
				accuracy: 30,
				capturedAt: now,
			},
		])

		await recomputeAssetPosition(asset.id, operation.id, { now })

		const positioned = await currentPositionOf(asset.id)
		expect(positioned?.lat).toBeCloseTo(48.9, 7)
		expect(positioned?.lon).toBeCloseTo(2.4, 7)
	})

	// Part 2: an entirely silent crew keeps its last known position: ages count from the
	// Moyen's latest reading, not from the server clock.
	it('keeps the most recent contributor when every contributor is silent', async () => {
		const { operation, asset, userId: userAId, otherUserId: userBId } = await crewOfTwo()
		const now = new Date()
		const reading = { operationId: operation.id, assetId: asset.id, accuracy: 10 }
		await db.insert(positions).values([
			{
				...reading,
				id: generateId(),
				userId: userAId,
				lat: 48.5003,
				lon: 2.5,
				capturedAt: new Date(now.getTime() - STALE_AFTER_MS - 5 * 60_000),
			},
			{
				...reading,
				id: generateId(),
				userId: userBId,
				lat: 48.5,
				lon: 2.5,
				capturedAt: new Date(now.getTime() - STALE_AFTER_MS - 60_000),
			},
		])

		await recomputeAssetPosition(asset.id, operation.id, { now })

		const positioned = await currentPositionOf(asset.id)
		expect(positioned?.lat).toBeCloseTo(48.5, 7)
		expect(positioned?.lon).toBeCloseTo(2.5, 7)
	})

	// Non-regression: an Asset with no crew at all still loses its projection row.
	it('deletes the current position when the Asset has no contributors at all', async () => {
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation, asset } = await openedOperationWithAssetAs(creatorCtx, org.id)

		await db.insert(assetPositions).values({
			assetId: asset.id,
			operationId: operation.id,
			lat: 1,
			lon: 1,
			lastCapturedAt: new Date(),
		})

		await recomputeAssetPosition(asset.id, operation.id)

		const rows = await db.select().from(assetPositions).where(eq(assetPositions.assetId, asset.id))
		expect(rows).toHaveLength(0)
	})
})

// The defect this covers: `recomputeAssetPosition`'s Tracker-path query
// (`SELECT DISTINCT tracker_id … WHERE asset_id = $1`) had no time bound, so a Tracker
// binding that stopped reporting stayed a "contributor" forever — the query's cost grew
// with the Asset's whole history rather than staying constant. `TRACKER_CONTRIBUTOR_LOOKBACK_MS`
// fixes that by excluding a Tracker whose most recent reading for this Asset is older
// than the window, independent of how much history sits behind it.
describe('Tracker contributor lookback window', () => {
	async function seedTrackerWithReading(assetId: string, operationId: string, capturedAt: Date) {
		const trackerId = crypto.randomUUID()
		await db.insert(trackers).values({
			id: trackerId,
			operationId,
			kind: 'fake',
			label: 'Fake tracker',
			secretHash: crypto.randomUUID(),
			assetId,
		})
		await db.insert(positions).values({
			id: crypto.randomUUID(),
			operationId,
			assetId,
			trackerId,
			lat: 48.6,
			lon: 2.2,
			accuracy: 10,
			capturedAt,
		})
		return trackerId
	}

	it('excludes a Tracker whose last reading is older than the lookback window, even as the sole contributor', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)

		const now = new Date()
		const beyondLookback = new Date(now.getTime() - TRACKER_CONTRIBUTOR_LOOKBACK_MS - 60_000)
		await seedTrackerWithReading(asset.id, operation.id, beyondLookback)

		await recomputeAssetPosition(asset.id, operation.id, { now })

		// No contributor at all (the User path is empty — no Assignment — and the
		// Tracker path excluded the only reading as out-of-window), so the projection
		// row is absent, same as the "no contributors at all" non-regression above.
		const rows = await db.select().from(assetPositions).where(eq(assetPositions.assetId, asset.id))
		expect(rows).toHaveLength(0)
	})

	// Contrast with the test above: this reading is already `stale` for *display*
	// (older than `STALE_AFTER_MS`) but still well within the lookback window
	// — proving the window is a distinct, much more generous bound on *candidacy*, not a
	// second staleness filter on top of `STALE_AFTER_MS`. `computeCurrentPosition`'s
	// "keep the single most recent contributor" fallback still applies.
	it('still considers a Tracker reading that is stale for display but within the lookback window', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)

		const now = new Date()
		const staleButWithinLookback = new Date(now.getTime() - STALE_AFTER_MS - 5 * 60_000)
		expect(now.getTime() - staleButWithinLookback.getTime()).toBeLessThan(
			TRACKER_CONTRIBUTOR_LOOKBACK_MS,
		)
		await seedTrackerWithReading(asset.id, operation.id, staleButWithinLookback)

		await recomputeAssetPosition(asset.id, operation.id, { now })

		const [positioned] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, asset.id))
		expect(positioned?.lat).toBeCloseTo(48.6)
		expect(positioned?.lon).toBeCloseTo(2.2)
	})
})
