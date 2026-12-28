import {
	and,
	count,
	db,
	desc,
	eq,
	importBatches,
	inArray,
	logEntries,
	operationMembers,
	poiAssignments,
	pointsOfInterest,
	users,
	zones,
} from '@faufil/db'
import {
	type ImportBatchSummary,
	createImportBatchInputSchema,
	deleteImportBatchResultSchema,
	generateId,
	importBatchIdInputSchema,
	importBatchSchema,
	importBatchSummarySchema,
	renameImportBatchInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole, requireOperationRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { resolveImportTypesInOperation } from '../import-batch-type-scope'
import { emitPoiBatchChanged, emitZoneBatchChanged } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { removePoisFromTours } from '../tour-gestures'
import { protectedProcedure, router } from '../trpc'
import { zonesOfBatchShown } from '../zone-recompute'

// Same Admin/Éditeur door as poi.ts's Admin-only create door / zone.ts's
// `requireZoneEditScope` — a Lot d'import isn't tied to one Organization's
// Assets, so a plain Operation-Role gate applies.
async function requireImportBatchEditScope(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
) {
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
}

async function loadImportBatchOrThrow(id: string) {
	const [batch] = await db.select().from(importBatches).where(eq(importBatches.id, id))
	if (!batch) throw new TRPCError({ code: 'NOT_FOUND' })
	return batch
}

// Shared by `previewDelete` (read-only) and `delete` (which
// commits it): a POI is "referenced" if a `poi_assignments` row ever targeted
// it (any, active or ended: the reasoning already applied to
// `poi_assignments.poi_id`'s `ON DELETE CASCADE`) or if a Journal entry
// targets it (e.g. a `poi.update` after import — see `points_of_interest`'s
// own `archivedAt` comment). A Zone has no assignments of its own, so only the
// Journal half applies to it.
async function computeImportBatchDeleteSplit(importBatchId: string) {
	const [poiRows, zoneRows] = await Promise.all([
		db
			.select({ id: pointsOfInterest.id })
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.importBatchId, importBatchId)),
		db.select({ id: zones.id }).from(zones).where(eq(zones.importBatchId, importBatchId)),
	])
	const poiIds = poiRows.map((row) => row.id)
	const zoneIds = zoneRows.map((row) => row.id)

	const [referencedByAssignment, referencedPoiByJournal, referencedZoneByJournal] =
		await Promise.all([
			poiIds.length
				? db
						.select({ poiId: poiAssignments.poiId })
						.from(poiAssignments)
						.where(inArray(poiAssignments.poiId, poiIds))
				: Promise.resolve([]),
			poiIds.length
				? db
						.select({ targetId: logEntries.targetId })
						.from(logEntries)
						.where(and(eq(logEntries.targetType, 'poi'), inArray(logEntries.targetId, poiIds)))
				: Promise.resolve([]),
			zoneIds.length
				? db
						.select({ targetId: logEntries.targetId })
						.from(logEntries)
						.where(and(eq(logEntries.targetType, 'zone'), inArray(logEntries.targetId, zoneIds)))
				: Promise.resolve([]),
		])

	const referencedPoiIds = new Set<string>([
		...referencedByAssignment.map((row) => row.poiId).filter((id): id is string => id !== null),
		...referencedPoiByJournal.map((row) => row.targetId).filter((id): id is string => id !== null),
	])
	const referencedZoneIds = new Set<string>(
		referencedZoneByJournal.map((row) => row.targetId).filter((id): id is string => id !== null),
	)

	return {
		poiIds,
		zoneIds,
		unreferencedPoiIds: poiIds.filter((id) => !referencedPoiIds.has(id)),
		unreferencedZoneIds: zoneIds.filter((id) => !referencedZoneIds.has(id)),
		archivedPoiIds: poiIds.filter((id) => referencedPoiIds.has(id)),
		archivedZoneIds: zoneIds.filter((id) => referencedZoneIds.has(id)),
	}
}

export const importBatchRouter = router({
	// Readable by any Operation member, Observer included — same door as
	// `poi.list`/`zone.list`, since a lot is just the provenance of entities
	// that door already exposes.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(importBatchSummarySchema))
		.query(async ({ ctx, input }) => {
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role) throw new TRPCError({ code: 'FORBIDDEN' })

			const batches = await db
				.select({
					id: importBatches.id,
					operationId: importBatches.operationId,
					organizationId: importBatches.organizationId,
					name: importBatches.name,
					sourceFilename: importBatches.sourceFilename,
					format: importBatches.format,
					createdByUserId: importBatches.createdByUserId,
					createdAt: importBatches.createdAt,
					archivedAt: importBatches.archivedAt,
					createdByUserName: users.name,
				})
				.from(importBatches)
				.leftJoin(users, eq(users.id, importBatches.createdByUserId))
				.where(eq(importBatches.operationId, input.operationId))
				.orderBy(desc(importBatches.createdAt))

			if (batches.length === 0) return []

			const batchIds = batches.map((batch) => batch.id)
			const [poiCounts, zoneCounts] = await Promise.all([
				db
					.select({ importBatchId: pointsOfInterest.importBatchId, value: count() })
					.from(pointsOfInterest)
					.where(inArray(pointsOfInterest.importBatchId, batchIds))
					.groupBy(pointsOfInterest.importBatchId),
				db
					.select({ importBatchId: zones.importBatchId, value: count() })
					.from(zones)
					.where(inArray(zones.importBatchId, batchIds))
					.groupBy(zones.importBatchId),
			])
			const poiCountById = new Map(poiCounts.map((row) => [row.importBatchId, row.value]))
			const zoneCountById = new Map(zoneCounts.map((row) => [row.importBatchId, row.value]))

			const summaries: ImportBatchSummary[] = batches.map((batch) => ({
				...batch,
				poiCount: poiCountById.get(batch.id) ?? 0,
				zoneCount: zoneCountById.get(batch.id) ?? 0,
			}))
			return summaries
		}),

	// The wizard's step 3 "Importer N objets" — features are already parsed and
	// type-mapped client-side (KML→GeoJSON conversion, attribute→POI Type
	// mapping, name resolution from the source file's own properties): the
	// server only ever inserts rows, it never parses a file. Transactional: the
	// lot and every entity it carries, or nothing at all.
	create: protectedProcedure
		.input(createImportBatchInputSchema)
		.output(importBatchSchema)
		.mutation(async ({ ctx, input }) => {
			await requireImportBatchEditScope(ctx.session, input.operationId)

			// The `IMPORT_BATCH_MAX_FEATURES` ceiling is enforced by
			// `createImportBatchInputSchema`'s own `.refine` — tRPC parses `input`
			// against it before this handler ever runs, server-side, regardless of
			// what the client itself checked. No separate runtime check needed here.

			// Zones share a single Type for the whole batch (unlike POI,
			// which maps per source attribute value); its `defaultKind` is read once,
			// same snapshot-then-independent rule as zone.create. Every Type the lot
			// names is checked against the Operation first.
			const zoneType = await resolveImportTypesInOperation(input)

			const batchId = generateId()
			const authorOrganizationId = await resolveAuthorOrganizationId(
				ctx.session.user.id,
				input.operationId,
			)

			const { batch, insertedPois, insertedZones } = await db.transaction(async (tx) => {
				const batchRow = await insertReturning(
					tx
						.insert(importBatches)
						.values({
							id: batchId,
							operationId: input.operationId,
							organizationId: authorOrganizationId,
							name: input.name,
							sourceFilename: input.sourceFilename,
							format: input.format,
							createdByUserId: ctx.session.user.id,
						})
						.returning(),
				)

				const insertedPois = input.pois.length
					? await tx
							.insert(pointsOfInterest)
							.values(
								input.pois.map((feature) => ({
									id: generateId(),
									operationId: input.operationId,
									name: feature.name,
									poiTypeId: feature.poiTypeId,
									lat: feature.lat,
									lon: feature.lon,
									importBatchId: batchId,
								})),
							)
							.returning()
					: []

				const insertedZones =
					input.zones.length && zoneType
						? await tx
								.insert(zones)
								.values(
									input.zones.map((feature) => ({
										id: generateId(),
										operationId: input.operationId,
										name: feature.name,
										type: zoneType.defaultKind,
										zoneTypeId: zoneType.id,
										geometry: feature.geometry,
										importBatchId: batchId,
									})),
								)
								.returning()
						: []

				return { batch: batchRow, insertedPois, insertedZones }
			})

			logSystemEvent({
				operationId: batch.operationId,
				actorId: ctx.session.user.id,
				code: 'IMPORT_BATCH_CREATED',
				description: `Lot « ${batch.name} » importé : ${insertedPois.length} point(s), ${insertedZones.length} zone(s).`,
				visibility: 'OPERATION',
				targetType: 'importBatch',
				targetId: batch.id,
				targetLabel: batch.name,
			})
			if (insertedPois.length > 0) emitPoiBatchChanged(batch.operationId)
			if (insertedZones.length > 0) zonesOfBatchShown(batch.operationId, batch.id)
			return batch
		}),

	rename: protectedProcedure
		.input(renameImportBatchInputSchema)
		.output(importBatchSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadImportBatchOrThrow(input.id)
			await requireImportBatchEditScope(ctx.session, existing.operationId)

			return insertReturning(
				db
					.update(importBatches)
					.set({ name: input.name })
					.where(eq(importBatches.id, input.id))
					.returning(),
			)
		}),

	// shared/in-base: hides every POI/Zone of this lot from
	// `poi.list`/`zone.list` for every viewer, reversibly. Distinct from the
	// per-device "masqué" checkbox (never synced, see map-layer-preferences.ts).
	archive: protectedProcedure
		.input(importBatchIdInputSchema)
		.output(importBatchSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadImportBatchOrThrow(input.id)
			await requireImportBatchEditScope(ctx.session, existing.operationId)

			const batchPois = await db
				.select({ id: pointsOfInterest.id })
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.importBatchId, input.id))
			await removePoisFromTours(
				batchPois.map((poi) => poi.id),
				ctx.session.user.id,
			)
			const row = await insertReturning(
				db
					.update(importBatches)
					.set({ archivedAt: new Date() })
					.where(eq(importBatches.id, input.id))
					.returning(),
			)
			emitPoiBatchChanged(row.operationId)
			emitZoneBatchChanged(row.operationId)
			return row
		}),

	unarchive: protectedProcedure
		.input(importBatchIdInputSchema)
		.output(importBatchSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadImportBatchOrThrow(input.id)
			await requireImportBatchEditScope(ctx.session, existing.operationId)

			const row = await insertReturning(
				db
					.update(importBatches)
					.set({ archivedAt: null })
					.where(eq(importBatches.id, input.id))
					.returning(),
			)
			emitPoiBatchChanged(row.operationId)
			zonesOfBatchShown(row.operationId, row.id)
			return row
		}),

	// Design 3h's own requirement ("le décompte annoncé avant confirmation") —
	// runs the exact same referenced/unreferenced split `delete` below commits,
	// read-only. Two round-trips of the same query rather than a client-side
	// re-derivation, so the dialog can never show a split the mutation itself
	// wouldn't produce.
	previewDelete: protectedProcedure
		.input(importBatchIdInputSchema)
		.output(deleteImportBatchResultSchema)
		.query(async ({ ctx, input }) => {
			const existing = await loadImportBatchOrThrow(input.id)
			const role = await getOperationRole(ctx.session, existing.operationId)
			if (!role) throw new TRPCError({ code: 'FORBIDDEN' })

			const split = await computeImportBatchDeleteSplit(input.id)
			return {
				deletedPoiCount: split.unreferencedPoiIds.length,
				deletedZoneCount: split.unreferencedZoneIds.length,
				archivedPoiCount: split.archivedPoiIds.length,
				archivedZoneCount: split.archivedZoneIds.length,
			}
		}),

	// A lot never touched deletes cleanly; a POI/Zone already
	// referenced by a dispatch or cited in the Journal is archived instead
	// (never hard-deleted — the cascade would destroy the dispatch/route/Journal
	// target it serves, same reasoning as for a `temporary` POI). The
	// split itself is recomputed here rather than trusted from `previewDelete`'s
	// earlier read — this mutation is the single source of truth for what
	// actually happens, in case anything referencing these rows changed between
	// the preview and the confirm click.
	delete: protectedProcedure
		.input(importBatchIdInputSchema)
		.output(deleteImportBatchResultSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await loadImportBatchOrThrow(input.id)
			await requireImportBatchEditScope(ctx.session, existing.operationId)

			const {
				poiIds,
				zoneIds,
				unreferencedPoiIds,
				unreferencedZoneIds,
				archivedPoiIds,
				archivedZoneIds,
			} = await computeImportBatchDeleteSplit(input.id)

			await removePoisFromTours([...unreferencedPoiIds, ...archivedPoiIds], ctx.session.user.id)
			await db.transaction(async (tx) => {
				if (unreferencedPoiIds.length) {
					await tx.delete(pointsOfInterest).where(inArray(pointsOfInterest.id, unreferencedPoiIds))
				}
				if (unreferencedZoneIds.length) {
					await tx.delete(zones).where(inArray(zones.id, unreferencedZoneIds))
				}
				if (archivedPoiIds.length) {
					await tx
						.update(pointsOfInterest)
						.set({ archivedAt: new Date() })
						.where(inArray(pointsOfInterest.id, archivedPoiIds))
				}
				if (archivedZoneIds.length) {
					await tx
						.update(zones)
						.set({ archivedAt: new Date() })
						.where(inArray(zones.id, archivedZoneIds))
				}
				// The remaining archived rows' `importBatchId` goes null via ON DELETE
				// SET NULL — they no longer need the batch to stay hidden, their own
				// `archivedAt` already does that job (see geo.ts's own comment).
				await tx.delete(importBatches).where(eq(importBatches.id, input.id))
			})

			const result = {
				deletedPoiCount: unreferencedPoiIds.length,
				deletedZoneCount: unreferencedZoneIds.length,
				archivedPoiCount: archivedPoiIds.length,
				archivedZoneCount: archivedZoneIds.length,
			}

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'IMPORT_BATCH_DELETED',
				description: `Lot « ${existing.name} » supprimé : ${result.deletedPoiCount + result.deletedZoneCount} objet(s) supprimé(s), ${result.archivedPoiCount + result.archivedZoneCount} archivé(s).`,
				visibility: 'OPERATION',
				targetType: 'importBatch',
				targetId: existing.id,
				targetLabel: existing.name,
			})
			if (poiIds.length > 0) emitPoiBatchChanged(existing.operationId)
			if (zoneIds.length > 0) emitZoneBatchChanged(existing.operationId)

			return result
		}),
})

// The author's Organization *at import time* — not necessarily
// the Operation's owning Organization in a multi-organization Operation.
// Resolved from `operationMembers`, same source `getOperationRole` reads,
// since a caller who passed `requireImportBatchEditScope` is necessarily a
// member of some participating Organization.
async function resolveAuthorOrganizationId(userId: string, operationId: string): Promise<string> {
	const [member] = await db
		.select({ organizationId: operationMembers.organizationId })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	if (!member?.organizationId) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Caller has no Organization membership within this Operation.',
		})
	}
	return member.organizationId
}
