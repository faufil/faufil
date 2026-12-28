import {
	and,
	assetPositionHistory,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	desc,
	eq,
	gte,
	inArray,
	isNull,
	lt,
	lte,
	positions,
	users,
} from '@faufil/db'
import {
	currentAssetPositionSchema,
	iconNameSchema,
	isTrailFetchTruncated,
	positionReportBatchInputSchema,
	positionReportInputSchema,
	sampleTrailHistory,
	setManualPositionInputSchema,
	setManualPositionOutputSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { requireAssetEditScopeInOperation } from '../asset-edit-scope'
import { requireOperationMembership } from '../authorization'
import { withCrewPlaces } from '../crew-places'
import { buildNextCursor, keysetPage } from '../db-helpers'
import { logManualPlacement } from '../manual-placement-journal'
import { writeManualPosition } from '../manual-position'
import { afterManualPositionMoved } from '../manual-position-effects'
import {
	assertNotCapturedAfterClosure,
	insertAndPublishPosition,
	insertAndPublishPositions,
} from '../position-ingest'
import {
	assertReportTargetResolved,
	resolveOwnOrganizationId,
	resolveReportTarget,
	toPositionReading,
} from '../position-report'
import { protectedProcedure, router } from '../trpc'

// The map trail (see `listHistory`). Max points returned per Asset after
// downsampling — enough to draw a smooth line, small enough to stay cheap over
// the wire and to render. TRAIL_FETCH_ROW_CAP_PER_ASSET is how many raw history
// rows to pull before downsampling; sized generously above a chatty Asset's raw
// GPS cadence (a row is one reading again, not one recompute), bounded
// so it still can't fetch unboundedly.
const MAX_TRAIL_POINTS = 500
const TRAIL_FETCH_ROW_CAP_PER_ASSET = 8000

export const positionRouter = router({
	// Requires an active Assignment (no "positionless floating user" state).
	// Inserts the raw reading (History, §2.7) synchronously, then publishes on MQTT to
	// trigger the asset_positions recompute asynchronously (apps/api's realtime.ts) —
	// MQTT stays strictly server-internal.
	//
	// Deliberately KEPT alongside `reportBatch` below rather than replaced: it is
	// the contract every already-deployed App Terrain build speaks, and the simplest path
	// for a genuinely single reading. The two share their entire authorization pass
	// (`resolveReportTarget`) and their ingest path, so neither can drift from the other.
	report: protectedProcedure
		.input(positionReportInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const target = await resolveReportTarget(ctx.session.user.id, input.operationId)
			assertReportTargetResolved(target)
			if (target.outcome === 'paused') return
			assertNotCapturedAfterClosure(target.closedAt, [input.capturedAt])

			await insertAndPublishPosition({
				operationId: input.operationId,
				assetId: target.assetId,
				userId: ctx.session.user.id,
				trackerId: null,
				// Opaque topic segment: the reporting crew member's own id.
				topicSegment: ctx.session.user.id,
				reading: toPositionReading(input),
			})
		}),

	// The grouped form. One authorization pass and one realtime broadcast for up
	// to 100 readings, instead of one of each per reading.
	//
	// Why it exists: the app fires a GPS fix about every 2s, and `httpBatchLink` only
	// groups what is scheduled in the same tick, so each fix was its own POST. On a
	// degraded network that piled up 100+ concurrent requests against one host — the
	// OkHttp-pool exhaustion already seen with SSE, which hangs every other
	// in-flight request too. The client now serializes and batches; this is the endpoint
	// that makes a batch cheap enough to be worth sending.
	//
	// Same two rejections as `report`, evaluated exactly once for the lot: no active
	// Assignment is a hard error, a paused (`unavailable`) Moyen is a silent drop
	// (nothing ingested, nothing broadcast, nothing queued client-side).
	reportBatch: protectedProcedure
		.input(positionReportBatchInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const target = await resolveReportTarget(ctx.session.user.id, input.operationId)
			assertReportTargetResolved(target)
			if (target.outcome === 'paused') return
			assertNotCapturedAfterClosure(
				target.closedAt,
				input.readings.map((reading) => reading.capturedAt),
			)

			await insertAndPublishPositions({
				operationId: input.operationId,
				assetId: target.assetId,
				userId: ctx.session.user.id,
				trackerId: null,
				topicSegment: ctx.session.user.id,
				readings: input.readings.map(toPositionReading),
			})
		}),

	// Manual placement (map drag, « Placer par coordonnées »): see `writeManualPosition`.
	setManualPosition: protectedProcedure
		.input(setManualPositionInputSchema)
		.output(setManualPositionOutputSchema)
		.mutation(async ({ ctx, input }) => {
			const asset = await requireAssetEditScopeInOperation(
				ctx.session,
				input.assetId,
				input.operationId,
			)
			const { saved, ...placement } = await writeManualPosition(input)
			logManualPlacement(ctx.session.user.id, input.operationId, asset, {
				...placement,
				current: saved !== null,
			})
			// An older point moved nothing, so nothing to broadcast or reroute.
			if (!saved) return { outcome: 'history' as const }
			afterManualPositionMoved(saved, asset.organizationId)
			return { outcome: 'current' as const }
		}),

	// Powers the map's first paint — the SSE subscription below only carries updates
	// from this point forward.
	listCurrent: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(currentAssetPositionSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const rows = await db
				.select({
					assetId: assetPositions.assetId,
					operationId: assetPositions.operationId,
					lat: assetPositions.lat,
					lon: assetPositions.lon,
					accuracy: assetPositions.accuracy,
					heading: assetPositions.heading,
					speed: assetPositions.speed,
					lastCapturedAt: assetPositions.lastCapturedAt,
					createdAt: assetPositions.createdAt,
					updatedAt: assetPositions.updatedAt,
					assetName: assets.name,
					assetTypeName: assetTypes.name,
				})
				.from(assetPositions)
				.innerJoin(assets, eq(assets.id, assetPositions.assetId))
				.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
				.where(eq(assetPositions.operationId, input.operationId))
			return withCrewPlaces(rows, input.operationId)
		}),

	// App Terrain's map — teammate markers. Deliberately not `listCurrent`
	// (no Organization filter, App PC's own query) — that would leak other
	// Organizations' Asset positions to a field user, the same boundary
	// assignment.listMyOrganizationRoster already draws. Per-User rather than
	// per-Asset, and excludes the caller themself: "équipiers" are the *other*
	// crew, each their own marker/label even when they share an Asset.
	listMyOrganizationCurrent: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.array(
				z.object({ userId: z.string(), userName: z.string(), lat: z.number(), lon: z.number() }),
			),
		)
		.query(async ({ ctx, input }) => {
			const organizationId = await resolveOwnOrganizationId(ctx.session.user.id, input.operationId)
			if (!organizationId) return []

			const rows = await db
				.select({
					userId: users.id,
					userName: users.name,
					lat: assetPositions.lat,
					lon: assetPositions.lon,
				})
				.from(assignments)
				.innerJoin(assets, eq(assets.id, assignments.assetId))
				.innerJoin(users, eq(users.id, assignments.userId))
				.innerJoin(assetPositions, eq(assetPositions.assetId, assignments.assetId))
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						isNull(assignments.endedAt),
						eq(assets.organizationId, organizationId),
					),
				)
			return rows.filter((row) => row.userId !== ctx.session.user.id)
		}),

	// App Terrain's map — Moyen (Asset) markers, the per-Asset companion to
	// `listMyOrganizationCurrent` above. Same Organization scoping (a field user
	// must never see another Organization's Asset positions, the boundary
	// `listMyOrganizationCurrent`/`assignment.listMyOrganizationRoster` already
	// draw), but keyed per-Asset rather than per-User: one marker per Moyen with
	// its Type's `icon` and its Status `color`, instead of a dot per crew member
	// (two crew sharing a boat used to render two overlapping user dots). Unlike
	// the per-User query, this deliberately does NOT exclude the caller's own
	// Asset — the self marker (the caller's own raw GPS fix) is a distinct
	// concern from "which Moyens are where", and a crew member wants to see their
	// own Moyen on the map too. `assetPositions` is already the per-Asset
	// accuracy-weighted projection (one row per Asset), so no client-side dedup
	// is needed.
	listMyOrganizationCurrentAssets: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.array(
				z.object({
					assetId: z.string(),
					assetName: z.string(),
					icon: iconNameSchema,
					color: z.string(),
					lat: z.number(),
					lon: z.number(),
					// Powers the "dernier envoi" line of the Moyen detail sheet;
					// already the projection's own freshness mark, just surfaced now.
					lastCapturedAt: z.date(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			// Same "resolve the caller's Organization from their own active
			// assignment" gate as `listMyOrganizationCurrent` above — a field user
			// with no current Asset has no Organization to scope to, and sees no
			// Moyens.
			const organizationId = await resolveOwnOrganizationId(ctx.session.user.id, input.operationId)
			if (!organizationId) return []

			return db
				.select({
					assetId: assetPositions.assetId,
					assetName: assets.name,
					// The icon lives on the Asset's Type (assetTypes.icon), its color on
					// the Asset's Status (assetStatusDefinitions.color) — unlike a POI
					// Type, which carries both. Resolved server-side here so the field
					// client needs neither `assetType.list` nor an asset-status list.
					icon: assetTypes.icon,
					color: assetStatusDefinitions.color,
					lat: assetPositions.lat,
					lon: assetPositions.lon,
					lastCapturedAt: assetPositions.lastCapturedAt,
				})
				.from(assetPositions)
				.innerJoin(assets, eq(assets.id, assetPositions.assetId))
				.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
				.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
				.where(
					and(
						eq(assetPositions.operationId, input.operationId),
						eq(assets.organizationId, organizationId),
					),
				)
		}),

	// Per-User (not per-Asset) freshest report — powers the presence dot on each
	// crew member row in the Moyens tab's expanded user list (operation workspace
	// re-skin). Distinct from `listCurrent`, which is the Asset-level
	// accuracy-weighted projection.
	listLatestByUser: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.array(
				z.object({
					userId: z.string(),
					capturedAt: z.date(),
					// Nullable end to end: a report may carry no battery at all (the
					// foreground-only provider has no battery API of its own).
					batteryLevel: z.number().nullable(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			// `DISTINCT ON` rather than the `max(captured_at)` aggregate this used to
			// be. The aggregate could only ever return the grouped column: any other field
			// alongside it would have to come from its own aggregate, and `max(battery_level)`
			// is the battery of *some* report, not of the one whose timestamp is displayed
			// next to it. Showing 80% beside a reading that actually reported 12% is worse
			// than showing nothing — this number is what tells a PC whether someone can keep
			// transmitting.
			//
			// `DISTINCT ON (user_id)` with a matching `ORDER BY` returns the whole freshest
			// row per user, so both values provably come from the same report.
			const rows = await db
				.selectDistinctOn([positions.userId], {
					userId: positions.userId,
					capturedAt: positions.capturedAt,
					batteryLevel: positions.batteryLevel,
				})
				.from(positions)
				.where(eq(positions.operationId, input.operationId))
				.orderBy(positions.userId, desc(positions.capturedAt))

			// `positions.userId` is nullable (Tracker-sourced rows carry
			// `trackerId` instead), and account anonymisation nulls it on old rows. This
			// is a per-*User* presence view, so the null-userId group is dropped, exactly as
			// the previous aggregate did.
			return rows.filter(
				(row): row is { userId: string; capturedAt: Date; batteryLevel: number | null } =>
					row.userId !== null && row.capturedAt !== null,
			)
		}),

	// The map trail — an Asset's computed positions since `since` (implicit
	// "until now", the simpler of the two shapes the ticket offered; widening
	// the window is just a re-query with an earlier `since`). Reads directly
	// from the persisted history, no read-time recomputation.
	// Gated by `requireOperationMembership` like every other read in
	// this router; "logged-in is enough, scoped by the operationId filter
	// itself" was the false premise that let a non-member read any Operation's
	// trail by guessing its id.
	//
	// Downsampled (sampleTrailHistory) to at most MAX_TRAIL_POINTS spread across
	// the whole requested window, ordered `desc` + returned oldest-first: a
	// trail is a "recent movement" view, so a wide window is thinned evenly
	// rather than the oldest end silently vanishing (the earlier fixed 500-row
	// fetch + 200-point cap made a "24h" trail stop at roughly the last hour for
	// an actively-reporting Asset — see the fetch limit below).
	listHistory: protectedProcedure
		.input(
			z
				.object({
					operationId: z.string().uuid(),
					assetId: z.string().uuid().optional(),
					assetIds: z.array(z.string().uuid()).min(1).optional(),
					// `z.coerce.date()`, not `z.date()` — this package's tRPC init
					// configures no superjson transformer, so a client-sent `Date`
					// crosses the wire as a plain JSON string; only an in-process test
					// caller (never real HTTP) passes an actual `Date` instance, which
					// is why this shipped without failing any test (same rationale as
					// `positionReportInputSchema.capturedAt` in @faufil/domain).
					since: z.coerce.date(),
					// Upper bound for the "remontée dans le temps" replay trail:
					// history up to the scrubbed instant T, not to now. Omitted for the
					// live trail (implicit "until now"), same `z.coerce.date()` wire
					// rationale as `since` above.
					until: z.coerce.date().optional(),
					stepMinutes: z.number().optional().default(1),
				})
				.refine(
					(data) =>
						data.assetId !== undefined || (data.assetIds !== undefined && data.assetIds.length > 0),
					{ message: 'Either assetId or assetIds must be provided' },
				),
		)
		.output(
			z.object({
				points: z.array(
					z.object({
						assetId: z.string().uuid(),
						lat: z.number(),
						lon: z.number(),
						heading: z.number().nullable(),
						speed: z.number().nullable(),
						// The GPS instant this point was captured at, which is what the
						// trail is drawn against. `computedAt` (server processing time) is kept
						// alongside rather than replaced, so existing consumers keep working and
						// a latency investigation still has the value it needs.
						capturedAt: z.date(),
						computedAt: z.date(),
					}),
				),
				// True when the raw fetch below hit
				// `TRAIL_FETCH_ROW_CAP_PER_ASSET`'s LIMIT, meaning some rows inside
				// [since, until] may have been dropped before sampling rather than
				// represented in `points`. A caller showing a trail as if it were
				// complete when it silently isn't was the exact gap the first replay
				// version left open.
				truncated: z.boolean(),
				// The step (`stepMinutes` or the window floor) left points out: thinned, not cut.
				sampled: z.boolean(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const targetAssetIds = input.assetIds ?? (input.assetId ? [input.assetId] : [])
			if (targetAssetIds.length === 0) return { points: [], truncated: false, sampled: false }

			const rows = await db
				.select({
					assetId: assetPositionHistory.assetId,
					lat: assetPositionHistory.lat,
					lon: assetPositionHistory.lon,
					heading: assetPositionHistory.heading,
					speed: assetPositionHistory.speed,
					capturedAt: assetPositionHistory.capturedAt,
					computedAt: assetPositionHistory.computedAt,
				})
				.from(assetPositionHistory)
				.where(
					and(
						eq(assetPositionHistory.operationId, input.operationId),
						inArray(assetPositionHistory.assetId, targetAssetIds),
						// The window is a window of the JOURNEY, so it is bounded by
						// when positions were captured, not by when the server got round to
						// processing them. Filtering on `computedAt` made a catch-up burst
						// land wholly inside whatever minute it was flushed in.
						gte(assetPositionHistory.capturedAt, input.since),
						// Bound the top of the window to T when replaying.
						input.until ? lte(assetPositionHistory.capturedAt, input.until) : undefined,
					),
				)
				.orderBy(desc(assetPositionHistory.capturedAt))
				// Enough raw rows to cover the whole window before downsampling: the old
				// `* 500` cap kept only the newest ~500 rows per Asset (about the last hour),
				// so a "24h" trail silently stopped there. A row is one raw GPS reading;
				// the sampler below spreads at most MAX_TRAIL_POINTS over the window.
				.limit(targetAssetIds.length * TRAIL_FETCH_ROW_CAP_PER_ASSET)

			const byAsset = new Map<string, typeof rows>()
			for (const row of rows) {
				let list = byAsset.get(row.assetId)
				if (!list) {
					list = []
					byAsset.set(row.assetId, list)
				}
				list.push(row)
			}

			// The downsampler spreads points across the *requested* window, so a
			// bounded replay trail thins over [since, T], not [since, now].
			const windowMs = (input.until?.getTime() ?? Date.now()) - input.since.getTime()
			const userStepMs = (input.stepMinutes ?? 1) * 60 * 1000
			const result: typeof rows = []
			for (const list of byAsset.values()) {
				// `list` is newest-first (rows come back `ORDER BY computed_at DESC`);
				// sampleTrailHistory returns them oldest-first (trail draw order).
				result.push(
					...sampleTrailHistory(list, { windowMs, userStepMs, maxPoints: MAX_TRAIL_POINTS }),
				)
			}
			return {
				points: result,
				truncated: isTrailFetchTruncated(
					rows.length,
					targetAssetIds.length,
					TRAIL_FETCH_ROW_CAP_PER_ASSET,
				),
				sampled: result.length < rows.length,
			}
		}),

	// App PC debug view: every raw per-User reading feeding this Asset
	// (History, §2.7), not the smoothed/computed trail `listHistory` above reads.
	// Unlike `listCurrent`/`listHistory` (Asset-level, unidentified data — no
	// extra gate needed), this carries per-User identity + precise GPS history, so
	// it requires at least Operation membership (any role) before reading — same
	// bar as message.ts's `send`. Keyset-paginated on (capturedAt, id) rather than
	// a plain offset: `positions` is append-only and keeps growing during the
	// exact "watch it live during a field test" debug session this view is for,
	// so an offset page would silently skip or repeat rows as new ones land ahead
	// of it. `id` (UUIDv7, time-ordered) is only the tie-break for
	// same-millisecond reports from different crew members — `capturedAt` is
	// still the primary sort the ticket asks for, not `id` alone.
	//
	// Cursor's `capturedAt` is a plain ISO string, not `z.date()`, on both ends —
	// this package's tRPC init (`../trpc.ts`) configures no superjson transformer,
	// so a `Date` output field actually crosses the wire as a string (client-side
	// type is `Serialize<Date>`); typing the cursor as `z.date()` on the input
	// side then fails to unify with that string-typed output when
	// `infiniteQueryOptions` feeds `nextCursor` back in as the next page's
	// `cursor`. The cursor is opaque to the client either way (it never reads or
	// formats it), so a string round-trip is simpler than fighting that mismatch.
	listRaw: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				assetId: z.string().uuid(),
				limit: z.number().int().min(1).max(100).default(50),
				cursor: z.object({ capturedAt: z.string(), id: z.string() }).nullish(),
			}),
		)
		.output(
			z.object({
				rows: z.array(
					z.object({
						id: z.string(),
						userId: z.string(),
						userName: z.string(),
						lat: z.number(),
						lon: z.number(),
						accuracy: z.number(),
						heading: z.number().nullable(),
						speed: z.number().nullable(),
						batteryLevel: z.number().nullable(),
						capturedAt: z.date(),
						receivedAt: z.date(),
					}),
				),
				nextCursor: z.object({ capturedAt: z.string(), id: z.string() }).nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)

			const cursor = input.cursor
				? { capturedAt: new Date(input.cursor.capturedAt), id: input.cursor.id }
				: null
			const joinedRows = await db
				.select({
					id: positions.id,
					userId: positions.userId,
					userName: users.name,
					lat: positions.lat,
					lon: positions.lon,
					accuracy: positions.accuracy,
					heading: positions.heading,
					speed: positions.speed,
					batteryLevel: positions.batteryLevel,
					capturedAt: positions.capturedAt,
					receivedAt: positions.receivedAt,
				})
				.from(positions)
				.innerJoin(users, eq(users.id, positions.userId))
				.where(
					and(
						eq(positions.operationId, input.operationId),
						eq(positions.assetId, input.assetId),
						cursor
							? keysetPage(
									lt(positions.capturedAt, cursor.capturedAt),
									eq(positions.capturedAt, cursor.capturedAt),
									lt(positions.id, cursor.id),
								)
							: undefined,
					),
				)
				.orderBy(desc(positions.capturedAt), desc(positions.id))
				.limit(input.limit)

			// `positions.userId` is now nullable, but the `innerJoin(users)`
			// above already excludes Tracker-sourced rows (null userId), so this only
			// narrows the type for the User-identified output; it drops nothing at
			// runtime and so leaves the keyset `limit`/`nextCursor` accounting intact.
			const rows = joinedRows.filter(
				(row): row is typeof row & { userId: string } => row.userId !== null,
			)

			return {
				rows,
				nextCursor: buildNextCursor(rows, input.limit, (last) => ({
					capturedAt: last.capturedAt.toISOString(),
					id: last.id,
				})),
			}
		}),

	// The dedicated live counterpart to `listMyOrganizationCurrent` above was
	// removed once App Terrain migrated onto `realtime.subscribeField` (the
	// merged field channel) — that channel applies the exact same
	// Organization-scoping rule (`field-position-visibility.ts`).
})
