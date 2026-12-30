import {
	and,
	assetPositionHistory,
	assetPositions,
	db,
	eq,
	operationMembers,
	pool,
	positions,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	createCaller,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

import type { User } from 'better-auth'

afterAll(async () => {
	await pool.end()
})

describe('position router', () => {
	it('weighs a 2-person crew by inverse accuracy', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)

		const { userId: secondUserId, ctx: secondCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: secondUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: adminUserId,
			assetId: asset.id,
		})
		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: secondUserId,
			assetId: asset.id,
		})

		// Precise source (accuracy 5, weight 0.2) should pull the average toward it
		// more than the degraded source (accuracy 50, weight 0.02), 44 m away so the
		// crew is gathered, not a plain arithmetic mean.
		await adminCaller.position.report({
			operationId: operation.id,
			lat: 48.0,
			lon: 2.0,
			accuracy: 5,
			capturedAt: new Date(),
		})
		await createCaller(secondCtx).position.report({
			operationId: operation.id,
			lat: 48.0004,
			lon: 2.0,
			accuracy: 50,
			capturedAt: new Date(),
		})

		const positioned = await waitFor(async () => {
			const rows = await adminCaller.position.listCurrent({ operationId: operation.id })
			const row = rows.find((r) => r.assetId === asset.id)
			// Both reports must have landed: strictly between the two, and much closer to
			// the precise one than the arithmetic mean (48.0002) would be.
			return row && row.lat > 48.0 && row.lat < 48.0004 ? row : undefined
		})
		expect(positioned.lat).toBeLessThan(48.0001)
		expect(positioned.accuracy).toBe(5)
	})

	it('report → asset_positions carries heading/speed from the single-crew reading', async () => {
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
			heading: 42,
			speed: 3.5,
			capturedAt: new Date(),
		})

		const positioned = await waitFor(async () => {
			const rows = await caller.position.listCurrent({ operationId: operation.id })
			return rows.find((row) => row.assetId === asset.id)
		})
		expect(positioned.heading).toBe(42)
		expect(positioned.speed).toBe(3.5)
	})

	it('stays null for heading/speed when no report has ever carried them', async () => {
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
		})
		expect(positioned.heading).toBeNull()
		expect(positioned.speed).toBeNull()
	})

	it('takes heading/speed from the most-recently-captured crew reading, never averaged', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await openedOperationWithAssetAs(adminCtx, org.id)
		const adminCaller = createCaller(adminCtx)

		const { userId: secondUserId, ctx: secondCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: secondUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: adminUserId,
			assetId: asset.id,
		})
		await adminCaller.assignment.assign({
			operationId: operation.id,
			userId: secondUserId,
			assetId: asset.id,
		})

		// Older reading: heading 10°. If heading were wrongly weighted-averaged
		// like lat/lon, 10° and 350° would average to 180° — the opposite
		// direction. The most-recently-captured reading (350°, reported second, 55 m
		// away: the crew is gathered) must win outright instead.
		await adminCaller.position.report({
			operationId: operation.id,
			lat: 48.0,
			lon: 2.0,
			accuracy: 10,
			heading: 10,
			speed: 1,
			capturedAt: new Date(Date.now() - 60_000),
		})
		await createCaller(secondCtx).position.report({
			operationId: operation.id,
			lat: 48.0005,
			lon: 2.0,
			accuracy: 10,
			heading: 350,
			speed: 9,
			capturedAt: new Date(),
		})

		const positioned = await waitFor(async () => {
			const rows = await adminCaller.position.listCurrent({ operationId: operation.id })
			const row = rows.find((r) => r.assetId === asset.id)
			return row && row.heading === 350 ? row : undefined
		})
		expect(positioned.heading).toBe(350)
		expect(positioned.speed).toBe(9)
	})

	it('listLatestByUser returns the freshest raw report per User, not per Asset', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const older = new Date(Date.now() - 60_000)
		const newer = new Date()
		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: older,
		})
		await caller.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: newer,
		})

		const rows = await caller.position.listLatestByUser({ operationId: operation.id })
		const row = rows.find((r) => r.userId === userId)
		expect(row).toBeDefined()
		expect(new Date(row?.capturedAt as Date).getTime()).toBe(newer.getTime())
	})

	// The battery shown beside the freshness must come from the *same* report.
	// The old `max(captured_at)` aggregate could not do this: any other column would have
	// needed its own aggregate, and `max(battery_level)` is the battery of some report,
	// not of the one whose timestamp is displayed next to it.
	it('listLatestByUser reports the battery of the freshest report, not the highest seen', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		// The older report has the *higher* battery on purpose: a `max()` would return 80.
		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: new Date(Date.now() - 60_000),
			batteryLevel: 80,
		})
		const newer = new Date()
		await caller.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: newer,
			batteryLevel: 12,
		})

		const row = (await caller.position.listLatestByUser({ operationId: operation.id })).find(
			(candidate) => candidate.userId === userId,
		)

		// Showing 80% beside a reading that actually reported 12% is worse than showing
		// nothing — this number is what tells a PC whether someone can keep transmitting.
		expect(row?.batteryLevel).toBe(12)
		expect(new Date(row?.capturedAt as Date).getTime()).toBe(newer.getTime())
	})

	it('listLatestByUser leaves the battery null when the report carried none', async () => {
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

		const row = (await caller.position.listLatestByUser({ operationId: operation.id })).find(
			(candidate) => candidate.userId === userId,
		)

		expect(row).toBeDefined()
		expect(row?.batteryLevel).toBeNull()
	})

	it('listMyOrganizationCurrent excludes the caller and other Organizations', async () => {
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

		// A teammate — same Organization, a different Asset.
		const teammateAsset = await caller.asset.create({
			name: 'Teammate Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const { userId: teammateUserId, ctx: teammateCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: teammateUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: teammateUserId,
			assetId: teammateAsset.id,
		})
		await createCaller(teammateCtx).position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: new Date(),
		})

		// A different Organization's own member — must never appear.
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
		await createCaller(otherCtx).position.report({
			operationId: operation.id,
			lat: 49.0,
			lon: 3.0,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const rows = await waitFor(async () => {
			const result = await caller.position.listMyOrganizationCurrent({ operationId: operation.id })
			return result.length > 0 ? result : undefined
		})
		expect(rows.map((r) => r.userId)).toEqual([teammateUserId])
	})

	it("listMyOrganizationCurrentAssets returns the caller's own and same-Organization Moyens (with icon+color), excluding other Organizations", async () => {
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

		// A teammate's Moyen — same Organization, a different Asset.
		const teammateAsset = await caller.asset.create({
			name: 'Teammate Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const { userId: teammateUserId, ctx: teammateCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: teammateUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: teammateUserId,
			assetId: teammateAsset.id,
		})
		await createCaller(teammateCtx).position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			capturedAt: new Date(),
		})

		// A different Organization's own Moyen — must never appear.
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
		await createCaller(otherCtx).position.report({
			operationId: operation.id,
			lat: 49.0,
			lon: 3.0,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const rows = await waitFor(async () => {
			const result = await caller.position.listMyOrganizationCurrentAssets({
				operationId: operation.id,
			})
			return result.length >= 2 ? result : undefined
		})
		// Unlike the per-User query above, this INCLUDES the caller's own Moyen —
		// the self marker is a separate concern from "which Moyens are where".
		expect(rows.map((r) => r.assetId).sort()).toEqual([asset.id, teammateAsset.id].sort())
		expect(rows.every((r) => typeof r.icon === 'string' && r.icon.length > 0)).toBe(true)
		expect(rows.every((r) => typeof r.color === 'string' && r.color.length > 0)).toBe(true)
		// The Moyen detail sheet's "dernier envoi" line.
		expect(rows.every((r) => r.lastCapturedAt instanceof Date)).toBe(true)
	})

	it('listHistory returns only the rows within the requested window, ordered', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		const HOUR = 60 * 60 * 1000
		// Seeded out of chronological order — the query must sort rather than
		// preserve insertion order.
		await db.insert(assetPositionHistory).values([
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.0,
				lon: 2.0,
				capturedAt: new Date(now - 5 * HOUR),
				computedAt: new Date(now - 5 * HOUR), // outside a 2h window
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.2,
				lon: 2.2,
				capturedAt: new Date(now - 1 * HOUR),
				computedAt: new Date(now - 1 * HOUR), // inside
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.1,
				lon: 2.1,
				capturedAt: new Date(now - 90 * 60 * 1000),
				computedAt: new Date(now - 90 * 60 * 1000), // inside, earlier than the row above
			},
		])

		const { points: history } = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since: new Date(now - 2 * HOUR),
		})
		expect(history.map((row) => [row.lat, row.lon])).toEqual([
			[48.1, 2.1],
			[48.2, 2.2],
		])
	})

	// The replay trail bounds the top of the window at T (`until`), not now.
	it('listHistory bounds the window at `until` when replaying up to T', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		const HOUR = 60 * 60 * 1000
		await db.insert(assetPositionHistory).values([
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.0,
				lon: 2.0,
				capturedAt: new Date(now - 5 * HOUR),
				computedAt: new Date(now - 5 * HOUR), // before T-3h..now: below `since`? no — within since
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.1,
				lon: 2.1,
				capturedAt: new Date(now - 4 * HOUR),
				computedAt: new Date(now - 4 * HOUR), // ≤ T (T = now-3h) → kept
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.9,
				lon: 2.9,
				capturedAt: new Date(now - 1 * HOUR),
				computedAt: new Date(now - 1 * HOUR), // after T → dropped
			},
		])

		const { points: history } = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since: new Date(now - 6 * HOUR),
			until: new Date(now - 3 * HOUR), // T
		})
		// Only the two samples at or before T survive; the post-T one is excluded.
		expect(history.map((row) => [row.lat, row.lon])).toEqual([
			[48.0, 2.0],
			[48.1, 2.1],
		])
	})

	it('listHistory accepts `since` as a wire-serialized ISO string, not just a Date instance', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		const HOUR = 60 * 60 * 1000
		await db.insert(assetPositionHistory).values({
			id: crypto.randomUUID(),
			assetId: asset.id,
			operationId: operation.id,
			lat: 48.2,
			lon: 2.2,
			capturedAt: new Date(now - 1 * HOUR),
			computedAt: new Date(now - 1 * HOUR),
		})

		// This package's tRPC init configures no superjson transformer (see
		// `listRaw`'s own comment on its cursor), so a real HTTP client's `Date`
		// crosses the wire as a plain JSON string — an in-process `new Date(...)`
		// above wouldn't catch a `z.date()`-typed input regressing (it only
		// fails once real JSON is in the loop), which is exactly how this input
		// shipped broken until now.
		const since = new Date(now - 2 * HOUR).toISOString() as unknown as Date
		const { points: history } = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since,
		})
		expect(history).toHaveLength(1)
	})

	it('listHistory spreads points across the whole window instead of truncating a wide one', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		const MINUTE = 60 * 1000
		// 210 rows, one every 2 minutes — spans 7h. Row `i`'s `computedAt` is
		// `now - (210 - i) * 2min`, so row 209 (lat 209) is the most recent and
		// row 0 (lat 0) the oldest. Regression guard: the old fetch(500)+cap(200)
		// would drop the oldest end of a wide window (a "24h" trail stopping at
		// the last hour); the windowed sampler keeps the full span instead.
		await db.insert(assetPositionHistory).values(
			Array.from({ length: 210 }, (_, i) => ({
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: i,
				lon: i,
				capturedAt: new Date(now - (210 - i) * 2 * MINUTE),
				computedAt: new Date(now - (210 - i) * 2 * MINUTE),
			})),
		)

		const { points: history, truncated } = await caller.position.listHistory({
			operationId: operation.id,
			assetId: asset.id,
			since: new Date(now - 8 * 60 * MINUTE),
		})
		// All 210 kept (under the 500-point cap, and 2min apart exceeds the
		// window-derived step) — the oldest is NOT dropped.
		expect(history).toHaveLength(210)
		expect(history[0]?.lat).toBe(0)
		expect(history[history.length - 1]?.lat).toBe(209)
		// Ordered ascending (oldest-first), the trail draw order.
		expect(history.map((row) => row.lat)).toEqual(
			[...history]
				.sort((a, b) => a.computedAt.getTime() - b.computedAt.getTime())
				.map((row) => row.lat),
		)
		// 210 raw rows is nowhere near the 8000-row fetch cap.
		expect(truncated).toBe(false)
	})

	it('listHistory supports assetIds batching and stepMinutes sampling', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: asset1 } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const asset2 = await caller.asset.create({
			name: 'Asset 2',
			assetTypeId: asset1.assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset1.statusId,
		})

		const now = Date.now()
		const MINUTE = 60 * 1000
		await db.insert(assetPositionHistory).values([
			{
				id: crypto.randomUUID(),
				assetId: asset1.id,
				operationId: operation.id,
				lat: 48.0,
				lon: 2.0,
				capturedAt: new Date(now - 10 * MINUTE),
				computedAt: new Date(now - 10 * MINUTE),
			},
			{
				id: crypto.randomUUID(),
				assetId: asset1.id,
				operationId: operation.id,
				lat: 48.1,
				lon: 2.1,
				capturedAt: new Date(now - 9 * MINUTE),
				computedAt: new Date(now - 9 * MINUTE), // 1 minute after previous -> sampled out if stepMinutes=5
			},
			{
				id: crypto.randomUUID(),
				assetId: asset1.id,
				operationId: operation.id,
				lat: 48.5,
				lon: 2.5,
				capturedAt: new Date(now - 4 * MINUTE),
				computedAt: new Date(now - 4 * MINUTE), // 6 minutes after first -> kept if stepMinutes=5
			},
			{
				id: crypto.randomUUID(),
				assetId: asset2.id,
				operationId: operation.id,
				lat: 49.0,
				lon: 3.0,
				capturedAt: new Date(now - 8 * MINUTE),
				computedAt: new Date(now - 8 * MINUTE),
			},
		])

		const { points: history } = await caller.position.listHistory({
			operationId: operation.id,
			assetIds: [asset1.id, asset2.id],
			since: new Date(now - 60 * MINUTE),
			stepMinutes: 5,
		})

		const asset1Points = history.filter((p) => p.assetId === asset1.id)
		const asset2Points = history.filter((p) => p.assetId === asset2.id)

		expect(asset1Points).toHaveLength(2) // 48.1 and 48.5 (48.0 sampled out)
		expect(asset1Points.map((p) => p.lat)).toEqual([48.1, 48.5])
		expect(asset2Points).toHaveLength(1)
		expect(asset2Points[0]?.lat).toBe(49.0)
	})

	it('report → recompute appends to assetPositionHistory, not just asset_positions', async () => {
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
			heading: 42,
			speed: 3.5,
			capturedAt: new Date(),
		})

		const history = await waitFor(async () => {
			const rows = await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, asset.id))
			return rows.length > 0 ? rows : undefined
		})
		expect(history).toHaveLength(1)
		expect(history[0]?.lat).toBeCloseTo(48.85)
		expect(history[0]?.lon).toBeCloseTo(2.35)
		// The trail carries heading/speed too, same "latest capturedAt
		// wins" rule as the live assetPositions row.
		expect(history[0]?.heading).toBe(42)
		expect(history[0]?.speed).toBe(3.5)
	})

	it('listRaw returns raw per-User readings newest first, joined with the reporting User', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const older = new Date(Date.now() - 60_000)
		const newer = new Date()
		await caller.position.report({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			accuracy: 10,
			capturedAt: older,
		})
		await caller.position.report({
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 8,
			heading: 90,
			speed: 3.5,
			batteryLevel: 42,
			capturedAt: newer,
		})

		const result = await caller.position.listRaw({ operationId: operation.id, assetId: asset.id })
		expect(result.rows).toHaveLength(2)
		expect(result.nextCursor).toBeNull()
		expect(result.rows[0]).toMatchObject({
			userId,
			userName: 'Router Test User',
			lat: 48.86,
			lon: 2.36,
			accuracy: 8,
			heading: 90,
			speed: 3.5,
			batteryLevel: 42,
		})
		expect(result.rows[1]).toMatchObject({ userId, lat: 48.85, lon: 2.35, heading: null })
	})

	it('listRaw rejects a caller with no membership in the Operation (FORBIDDEN)', async () => {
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

		// Signed up, but never added to this Operation via `operationMembers` or an
		// Assignment — a bare authenticated stranger, the exact caller this
		// membership check exists to reject.
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).position.listRaw({ operationId: operation.id, assetId: asset.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The read-scoping floor: `listCurrent`, `listHistory`, and
	// `listLatestByUser` used to be readable by any logged-in caller who merely
	// knew an operationId, no relationship to the Operation required.
	it('listCurrent/listHistory/listLatestByUser reject a caller with no membership on the Operation', async () => {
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

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const stranger = createCaller(strangerCtx)
		await expect(
			stranger.position.listCurrent({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			stranger.position.listHistory({
				operationId: operation.id,
				assetId: asset.id,
				since: new Date(Date.now() - 60_000),
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			stranger.position.listLatestByUser({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('listRaw scopes to the given assetId, excluding other Assets in the same Operation', async () => {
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

		const otherAsset = await caller.asset.create({
			name: 'Other Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const { userId: otherUserId, ctx: otherCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: otherUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: otherUserId,
			assetId: otherAsset.id,
		})
		await createCaller(otherCtx).position.report({
			operationId: operation.id,
			lat: 49.0,
			lon: 3.0,
			accuracy: 10,
			capturedAt: new Date(),
		})

		const result = await caller.position.listRaw({ operationId: operation.id, assetId: asset.id })
		expect(result.rows).toHaveLength(1)
		expect(result.rows[0]?.userId).toBe(userId)
	})

	it('listRaw keyset-paginates without gaps or duplicates as more rows land ahead of the cursor', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		const SECOND = 1000
		// Row `i`'s capturedAt is `now - (25 - i) * SECOND`, so row 24 is the most
		// recent and row 0 the oldest — seeded directly (not via `report`) to
		// control capturedAt precisely across a large-enough set to force several
		// pages at limit: 10.
		await db.insert(positions).values(
			Array.from({ length: 25 }, (_, i) => ({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: i,
				lon: i,
				accuracy: 10,
				capturedAt: new Date(now - (25 - i) * SECOND),
			})),
		)

		const seen: number[] = []
		let cursor: { capturedAt: string; id: string } | undefined
		for (let page = 0; page < 10; page++) {
			const result: Awaited<ReturnType<typeof caller.position.listRaw>> =
				await caller.position.listRaw({
					operationId: operation.id,
					assetId: asset.id,
					limit: 10,
					cursor,
				})
			seen.push(...result.rows.map((row) => row.lat))
			if (!result.nextCursor) break
			cursor = result.nextCursor
		}

		expect(seen).toHaveLength(25)
		// Strictly descending (lat === seed order), and every value 0..24 exactly
		// once — no row skipped or repeated across the page boundary.
		expect(seen).toEqual(Array.from({ length: 25 }, (_, i) => 24 - i))
	})
})
