import {
	and,
	assetStatusDefinitions,
	assetTypes,
	assets,
	db,
	eq,
	isNull,
	operations,
	organizationTrackers,
	trackers,
} from '@faufil/db'
import {
	createFakeTrackerInputSchema,
	fakeTrackerSchema,
	generateId,
	reportByNodeBatchInputSchema,
	reportByNodeInputSchema,
	spawnFakeTrackersInputSchema,
	trackerReportInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireInstanceManager, requireTrainingOperationEditScope } from '../authorization'
import { insertReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalFakesSpawned } from '../operation-object-journal'
import { insertAndPublishPosition } from '../position-ingest'
import { emitAssetCreated } from '../realtime-events'
import {
	type PauseCache,
	applyNodeReport,
	resolveNodeBinding,
	wasTrackerReadingCapturedDuringPause,
} from '../tracker-node-report'
import { generateTrackerSecret, hashTrackerSecret } from '../tracker-secret'
import { protectedProcedure, publicProcedure, router } from '../trpc'

// Scatter a spawn point uniformly within a disk of `radiusMeters` around a
// centre (uniform in area: `sqrt(random)` keeps points from clustering at the middle).
// A flat-earth offset is plenty at the few-kilometre scale of a single Operation.
function dispersePointInRadius(
	centerLat: number,
	centerLon: number,
	radiusMeters: number,
): { lat: number; lon: number } {
	const angle = Math.random() * 2 * Math.PI
	const distance = Math.sqrt(Math.random()) * radiusMeters
	const dLat = (distance * Math.cos(angle)) / 111_320
	const dLon = (distance * Math.sin(angle)) / (111_320 * Math.cos((centerLat * Math.PI) / 180))
	return { lat: centerLat + dLat, lon: centerLon + dLon }
}

// Shared by `create` and `spawnFakes`: mint a secret, store its hash (report
// auth) + the clear value (fake-only, listable) + the spawn point, and return the
// provisioned row in the `fakeTrackerSchema` shape with the clear secret.
async function insertFakeTracker(params: {
	operationId: string
	assetId: string
	label: string
	spawnLat: number
	spawnLon: number
}): Promise<z.infer<typeof fakeTrackerSchema>> {
	const secret = generateTrackerSecret()
	const row = await insertReturning(
		db
			.insert(trackers)
			.values({
				id: generateId(),
				operationId: params.operationId,
				kind: 'fake',
				label: params.label,
				secretHash: hashTrackerSecret(secret),
				secret,
				assetId: params.assetId,
				spawnLat: params.spawnLat,
				spawnLon: params.spawnLon,
			})
			.returning(),
	)
	return {
		id: row.id,
		operationId: row.operationId,
		assetId: params.assetId,
		label: row.label,
		secret,
		spawnLat: row.spawnLat,
		spawnLon: row.spawnLon,
		lastSeenAt: row.lastSeenAt,
		createdAt: row.createdAt,
	}
}

// A fake Tracker always carries both `assetId` and `secret` by construction
// (insertFakeTracker above never leaves either null) — this just narrows the two
// nullable columns to non-null for the callers below, which only ever see fake
// Trackers. Shared by `list`/`listAllTrainingFakes`, which used to repeat the same
// guard with two different output shapes.
function requireFakeTrackerIdentity<T extends { assetId: string | null; secret: string | null }>(
	row: T,
): (T & { assetId: string; secret: string }) | null {
	return row.assetId && row.secret ? { ...row, assetId: row.assetId, secret: row.secret } : null
}

// The injection channel's device auth. A Tracker presents its own secret,
// preferring the dedicated `x-tracker-secret` header and falling back to
// `Authorization: Bearer <secret>` (the shape a Meshtastic gateway or external API
// caller would use). Returns the raw token; the caller hashes and looks it up.
const TRACKER_SECRET_HEADER = 'x-tracker-secret'
const BEARER_PREFIX = 'Bearer '

function extractTrackerSecret(headers: Headers | undefined): string | null {
	if (!headers) return null
	const direct = headers.get(TRACKER_SECRET_HEADER)
	if (direct) return direct
	const authorization = headers.get('authorization')
	if (authorization?.startsWith(BEARER_PREFIX)) {
		return authorization.slice(BEARER_PREFIX.length).trim() || null
	}
	return null
}

export const trackerRouter = router({
	// The non-User injection path. Authenticated by the Tracker's own
	// secret (not a session), it derives `operationId`/`assetId` from the Tracker
	// row — never from the caller — then converges on the *same* `positions` insert
	// and MQTT publish as `position.report`, so the `asset_positions` recompute fires
	// identically. `position.report` (the human/app path) is untouched.
	report: publicProcedure
		.input(trackerReportInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const secret = extractTrackerSecret(ctx.headers)
			if (!secret) throw new TRPCError({ code: 'UNAUTHORIZED' })

			const [tracker] = await db
				.select()
				.from(trackers)
				.where(eq(trackers.secretHash, hashTrackerSecret(secret)))
			// An ended binding no longer accepts readings, its secret included.
			if (!tracker || tracker.endedAt) throw new TRPCError({ code: 'UNAUTHORIZED' })

			// A device/fake Tracker owns an `assetId` (fixed Moyen). A User Tracker
			// (assetId null, Moyen resolved via Assignment) is not handled yet and has
			// no report path yet — reject rather than insert a position with no Moyen.
			if (!tracker.assetId) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'Tracker has no assetId (User Tracker reporting is not supported yet)',
				})
			}
			// Moyen in Pause at capture time, dropped silently as for the phone.
			if (await wasTrackerReadingCapturedDuringPause(tracker.assetId, input.capturedAt)) return

			// Shared insert + MQTT fan-out (see position-ingest.ts). The recompute
			// consumer keys on operationId (topic) + assetId (payload) only; the last
			// topic segment is opaque, so the tracker id stands in for the user id.
			await insertAndPublishPosition({
				operationId: tracker.operationId,
				assetId: tracker.assetId,
				userId: null,
				trackerId: tracker.id,
				topicSegment: `tracker-${tracker.id}`,
				reading: {
					lat: input.lat,
					lon: input.lon,
					accuracy: input.accuracy,
					heading: input.heading ?? null,
					speed: input.speed ?? null,
					batteryLevel: input.batteryLevel ?? null,
					capturedAt: input.capturedAt,
				},
			})

			// Device housekeeping — freshness + battery (firmware version is set at
			// provisioning). `batteryLevel` only overwrites when this report
			// carried one, so a payload without it doesn't blank a known level.
			await db
				.update(trackers)
				.set({
					lastSeenAt: new Date(),
					batteryLevel: input.batteryLevel ?? tracker.batteryLevel,
				})
				.where(eq(trackers.id, tracker.id))
		}),

	// The unified Meshtastic injection channel. Resolves `nodeId → active
	// binding` server-side (the device never authenticates itself) and converges on the same
	// positions insert + recompute as `tracker.report`. Auth is the caller's *session*: an
	// Admin/Éditeur (the private App PC serial bridge) or an Instance Manager (the public
	// MQTT daemon). An unknown/unbound node is a clean reject (NOT_FOUND), not a 500.
	reportByNode: protectedProcedure
		.input(reportByNodeInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await applyNodeReport(await resolveNodeBinding(ctx.session, input.nodeId), input)
		}),

	// Batch form for the App PC bridge forwarding several decoded frames at once.
	// Resolve every report first (a bad nodeId rejects the whole call before any insert, so a
	// resolution failure never leaves a partial batch applied), then apply them.
	reportByNodeBatch: protectedProcedure
		.input(reportByNodeBatchInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const resolved = await Promise.all(
				input.reports.map(async (report) => ({
					...(await resolveNodeBinding(ctx.session, report.nodeId)),
					report,
				})),
			)
			const pauseCache: PauseCache = new Map()
			for (const { report, ...target } of resolved) {
				await applyNodeReport(target, report, pauseCache)
			}
		}),

	// Provision one fake Tracker on an existing Moyen. TRAINING-gated
	// (structurally forbids fake data on a REAL Operation) + Admin/Editor. Mints a
	// secret, stores its hash + the clear value (fake-only, so `list` can return it),
	// and returns the clear secret in this response.
	create: protectedProcedure
		.input(createFakeTrackerInputSchema)
		.output(fakeTrackerSchema)
		.mutation(async ({ ctx, input }) => {
			await requireTrainingOperationEditScope(ctx.session, input.operationId)

			const [asset] = await db.select().from(assets).where(eq(assets.id, input.assetId))
			if (!asset || asset.operationId !== input.operationId) {
				throw new TRPCError({ code: 'NOT_FOUND', message: 'Asset not found in this operation' })
			}

			const tracker = await insertFakeTracker({
				operationId: input.operationId,
				assetId: input.assetId,
				label: input.label ?? asset.name,
				spawnLat: input.initialLat,
				spawnLon: input.initialLon,
			})
			return journalCreated(ctx.session.user.id, 'tracker', tracker)
		}),

	// The fake Trackers of a TRAINING Operation, WITH their clear secrets, for
	// the fake-positions driver to discover tokens + assetId + spawn point. Same TRAINING+Admin
	// gate as the rest; a real Tracker would never be listed with its secret.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(fakeTrackerSchema))
		.query(async ({ ctx, input }) => {
			await requireTrainingOperationEditScope(ctx.session, input.operationId)

			const rows = await db
				.select()
				.from(trackers)
				.where(and(eq(trackers.operationId, input.operationId), eq(trackers.kind, 'fake')))
			return rows.flatMap((row) => {
				const identity = requireFakeTrackerIdentity(row)
				if (!identity) return []
				return [
					{
						id: identity.id,
						operationId: identity.operationId,
						assetId: identity.assetId,
						label: identity.label,
						secret: identity.secret,
						spawnLat: identity.spawnLat,
						spawnLon: identity.spawnLon,
						lastSeenAt: identity.lastSeenAt,
						createdAt: identity.createdAt,
					},
				]
			})
		}),

	// cross-operation discovery for the permanent `fake-positions` daemon.
	// `list` above is single-op and gated on Operation Admin/Éditeur;
	// a daemon that covers EVERY exercise at once can't authenticate per-op, so this
	// enumerates the fake Trackers of every TRAINING operation of the instance in one
	// call. It is a platform-wide, cross-Operation read — the only authority for that is
	// the Instance Manager role, so it is gated on
	// `requireInstanceManager` rather than the per-op door. The TRAINING gate
	// stays *structural*: the join filters `operation.type = 'TRAINING'`, so even an
	// Instance Manager never pulls a REAL operation's trackers here (the report path is
	// TRAINING-only too — there is no way to inject into a REAL op). Carries
	// `operationStatus` so the daemon animates only ACTIVE ops (idle otherwise) without a
	// second query per op.
	listAllTrainingFakes: protectedProcedure
		.output(
			z.array(
				z.object({
					operationId: z.string(),
					operationName: z.string(),
					operationStatus: z.enum(['PREPARING', 'ACTIVE', 'CLOSED']),
					trackerId: z.string(),
					assetId: z.string(),
					secret: z.string(),
					spawnLat: z.number().nullable(),
					spawnLon: z.number().nullable(),
				}),
			),
		)
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)

			const rows = await db
				.select({
					operationId: operations.id,
					operationName: operations.name,
					operationStatus: operations.status,
					trackerId: trackers.id,
					assetId: trackers.assetId,
					secret: trackers.secret,
					spawnLat: trackers.spawnLat,
					spawnLon: trackers.spawnLon,
				})
				.from(trackers)
				.innerJoin(
					operations,
					and(eq(operations.id, trackers.operationId), eq(operations.type, 'TRAINING')),
				)
				.where(eq(trackers.kind, 'fake'))

			return rows.flatMap((row) => {
				const identity = requireFakeTrackerIdentity(row)
				return identity ? [identity] : []
			})
		}),

	// The public-reception daemon's discovery query. Instance-Manager-gated
	// (the daemon authenticates as an IM, like fake-positions): the distinct node ids of every
	// active public-mode Meshtastic binding across the whole instance — a live `trackers`
	// binding (endedAt null) whose Organization Tracker is `mode='public'`. The daemon forwards
	// only frames from these nodes off the global broker.
	listPublicMeshtasticNodes: protectedProcedure
		.output(z.array(z.object({ nodeId: z.string() })))
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			return db
				.selectDistinct({ nodeId: organizationTrackers.nodeId })
				.from(trackers)
				.innerJoin(
					organizationTrackers,
					eq(organizationTrackers.id, trackers.organizationTrackerId),
				)
				.where(and(eq(organizationTrackers.mode, 'public'), isNull(trackers.endedAt)))
		}),

	// Remove a fake Tracker. Its `positions` cascade away with it through the FK:
	// fake readings are throwaway TRAINING data, and the `positions` exactly-one
	// CHECK forbids orphaning them by nulling `trackerId`, so cascade is the clean
	// choice. The gate is resolved from the Tracker's own Operation.
	delete: protectedProcedure
		.input(z.object({ trackerId: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [tracker] = await db.select().from(trackers).where(eq(trackers.id, input.trackerId))
			if (!tracker) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireTrainingOperationEditScope(ctx.session, tracker.operationId)
			await db.delete(trackers).where(eq(trackers.id, input.trackerId))
			journalDeleted(ctx.session.user.id, 'tracker', tracker)
		}),

	// Populate a TRAINING exercise in one gesture: `count` minimal Moyens, each
	// with a fake Tracker, spawn points scattered within `radiusMeters` of the centre.
	// Reuses the Operation's own default Asset Type / Status (seeded at creation) and
	// its owning Organization, so a spawned Moyen is indistinguishable from a hand-made
	// one on the map.
	spawnFakes: protectedProcedure
		.input(spawnFakeTrackersInputSchema)
		.output(z.array(fakeTrackerSchema))
		.mutation(async ({ ctx, input }) => {
			const operation = await requireTrainingOperationEditScope(ctx.session, input.operationId)

			const [assetType] = await db
				.select()
				.from(assetTypes)
				.where(eq(assetTypes.operationId, input.operationId))
				.limit(1)
			const [status] = await db
				.select()
				.from(assetStatusDefinitions)
				// `available`, never whatever row comes first, or a fake born in
				// Pause would never move.
				.where(
					and(
						eq(assetStatusDefinitions.operationId, input.operationId),
						eq(assetStatusDefinitions.code, 'available'),
					),
				)
			// A spawned Moyen is owned by the Operation's owning Organization; a
			// TRAINING Operation normally has one, but an ownerless Operation (owner
			// dissolved) can't host new Assets.
			const organizationId = operation.owningOrganizationId
			if (!assetType || !status || !organizationId) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message:
						'Operation has no default asset type/status/owning organization to spawn against',
				})
			}

			const created: z.infer<typeof fakeTrackerSchema>[] = []
			for (let i = 0; i < input.count; i++) {
				const spawn = dispersePointInRadius(input.centerLat, input.centerLon, input.radiusMeters)
				const label = `Faux moyen ${i + 1}`
				const assetId = generateId()
				await db.insert(assets).values({
					id: assetId,
					name: label,
					assetTypeId: assetType.id,
					organizationId,
					operationId: input.operationId,
					statusId: status.id,
				})
				const [assetRow] = await db.select().from(assets).where(eq(assets.id, assetId))
				if (assetRow) emitAssetCreated(assetRow)

				created.push(
					await insertFakeTracker({
						operationId: input.operationId,
						assetId,
						label,
						spawnLat: spawn.lat,
						spawnLon: spawn.lon,
					}),
				)
			}
			return journalFakesSpawned(ctx.session.user.id, input.operationId, created)
		}),
})
