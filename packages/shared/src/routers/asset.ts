import {
	and,
	asc,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	isNull,
	teams,
} from '@faufil/db'
import {
	assetSchema,
	createAssetInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderAssetsInputSchema,
	updateAssetInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { assetStatusJournalLabel } from '../asset-status-journal-label'
import {
	requireOperationEditScope,
	requireOperationEditScopeForOrganizations,
	requireOperationMembership,
	requireOperationRole,
} from '../authorization'
import { insertReturning, requireEntityInOperation, updateReturning } from '../db-helpers'
import { deleteAsset } from '../operation-deletion'
import { requireParticipatingOrganization } from '../participating-organization'
import { emitAssetCreated, emitAssetDeleted, emitAssetUpdated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { applyStatusToTour, freeTourOf } from '../tour-gestures'
import { protectedProcedure, router } from '../trpc'
import { readAssetForMember } from './asset-read'
import { logAssetUpdate } from './asset-update-journal'

async function requireAssetEditScope(
	session: Parameters<typeof requireOperationEditScope>[0],
	assetId: string,
) {
	const [existing] = await db.select().from(assets).where(eq(assets.id, assetId))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	await requireOperationEditScope(session, existing.operationId, existing.organizationId)
	return existing
}

export const assetRouter = router({
	create: protectedProcedure
		.input(createAssetInputSchema)
		.output(assetSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationEditScope(ctx.session, input.operationId, input.organizationId)
			// The Organization must take part in the Operation, even for an Admin.
			await requireParticipatingOrganization(input.operationId, input.organizationId)

			// assetTypeId/statusId (and teamId, below) must each belong to this
			// Operation: a foreign one used to reach the insert
			// unchecked, mixing another Operation's catalog onto this Asset.
			await requireEntityInOperation(
				db.select().from(assetTypes).where(eq(assetTypes.id, input.assetTypeId)),
				input.operationId,
			)
			const status = await requireEntityInOperation(
				db
					.select()
					.from(assetStatusDefinitions)
					.where(eq(assetStatusDefinitions.id, input.statusId)),
				input.operationId,
			)
			if (input.teamId) {
				await requireEntityInOperation(
					db.select().from(teams).where(eq(teams.id, input.teamId)),
					input.operationId,
				)
			}

			// A new Asset lands at the end of its own périmètre
			// (its Team, or the "sans équipe" bucket when it has none — see asset.reorder).
			const teamScope = input.teamId ?? null
			const existing = await db
				.select({ position: assets.position })
				.from(assets)
				.where(
					and(
						eq(assets.operationId, input.operationId),
						teamScope ? eq(assets.teamId, teamScope) : isNull(assets.teamId),
					),
				)

			const id = generateId()
			const row = await insertReturning(
				db
					.insert(assets)
					.values({
						id,
						name: input.name,
						assetTypeId: input.assetTypeId,
						organizationId: input.organizationId,
						operationId: input.operationId,
						teamId: input.teamId,
						statusId: input.statusId,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)

			// Fire-and-forget, same precedent as notifyPoiAssignment (poi-assignment.ts) —
			// logSystemEvent never throws (catches and logs internally), so nothing here
			// needs to await or .catch() it.
			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSET_CREATED',
				description: `${row.name} créé.`,
				newStatusCode: status.code ?? undefined, // The sheet's first status
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: row.id,
				targetLabel: row.name,
			})
			emitAssetCreated(row)
			return row
		}),

	// Sorted server-side with a stable tie-break. Sorting
	// on `position` alone (not grouped by `teamId` in the query) is enough: it's a
	// dense 0..n-1 numbering per périmètre, so rows naturally cluster together once a
	// client groups them by Team the way the Coordination panel already does.
	//
	// `operationId` used to be optional, and omitting it returned every
	// non-archived Asset on the instance, cross-Operation; no caller in
	// apps/command/apps/field ever did, so this closes an unused, unscoped door
	// rather than a real code path.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(assetSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			// Archived (temporary, History-carrying) Moyens are hidden from the
			// Operation's active Moyen list; their rows stay intact for retention.
			return db
				.select()
				.from(assets)
				.where(and(eq(assets.operationId, input.operationId), isNull(assets.archivedAt)))
				.orderBy(asc(assets.position), asc(assets.createdAt), asc(assets.id))
		}),

	// The complete ordered list of ids for one périmètre:
	// a single Team (`teamId` set) or the Operation's "sans équipe" bucket (`teamId`
	// null). Gated by `requireOperationEditScopeForOrganizations` — same permission
	// boundary as every other write mutation in this router, generalized:
	// the "sans équipe" bucket in particular can hold Assets from every participating
	// Organization at once, so every distinct organizationId present must clear the
	// Éditeur-owns-this-Organization check; an Operation Role is not enough.
	reorder: protectedProcedure
		.input(reorderAssetsInputSchema)
		.output(z.array(assetSchema))
		.mutation(async ({ ctx, input }) => {
			const scope = await db
				.select({ id: assets.id, organizationId: assets.organizationId })
				.from(assets)
				.where(
					and(
						eq(assets.operationId, input.operationId),
						input.teamId ? eq(assets.teamId, input.teamId) : isNull(assets.teamId),
						isNull(assets.archivedAt),
					),
				)

			await requireOperationEditScopeForOrganizations(ctx.session, input.operationId, [
				...new Set(scope.map((row) => row.organizationId)),
			])

			const failure = validateReorder(
				input.orderedIds,
				scope.map((row) => row.id),
			)
			if (failure) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: `Reorder rejected (${failure.reason}): ${failure.ids.join(', ')}`,
				})
			}

			await db.transaction(async (tx) => {
				for (const { id, position } of renumber(input.orderedIds)) {
					await tx.update(assets).set({ position }).where(eq(assets.id, id))
				}
			})

			const reordered = await db
				.select()
				.from(assets)
				.where(
					and(
						eq(assets.operationId, input.operationId),
						input.teamId ? eq(assets.teamId, input.teamId) : isNull(assets.teamId),
					),
				)
				.orderBy(asc(assets.position), asc(assets.createdAt), asc(assets.id))
			for (const row of reordered) emitAssetUpdated(row)
			return reordered
		}),

	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(assetSchema.nullable())
		.query(({ ctx, input }) => readAssetForMember(ctx.session, input.id)),

	// organizationId/operationId are immutable after creation —
	// `updateAssetInputSchema` deliberately has no fields for them, so there's
	// nothing here that could change an Asset's org/operation attachment.
	update: protectedProcedure
		.input(updateAssetInputSchema)
		.output(assetSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireAssetEditScope(ctx.session, input.id)
			const { id, ...changes } = input

			// A changed assetTypeId/statusId/teamId must each stay within this
			// Asset's own Operation, same reasoning as `create`'s own checks above.
			if (changes.assetTypeId !== undefined) {
				await requireEntityInOperation(
					db.select().from(assetTypes).where(eq(assetTypes.id, changes.assetTypeId)),
					existing.operationId,
				)
			}
			if (changes.statusId !== undefined) {
				await requireEntityInOperation(
					db
						.select()
						.from(assetStatusDefinitions)
						.where(eq(assetStatusDefinitions.id, changes.statusId)),
					existing.operationId,
				)
			}

			// An Asset moved to a different périmètre (a new
			// Team, or out to "sans équipe") is a new entry there and lands at that
			// périmètre's end, same as a freshly created one; it never keeps a `position`
			// that was only ever meaningful in its old périmètre; own `teamId` excluded
			// from the scope query since this row hasn't moved yet.
			const teamId = 'teamId' in changes ? (changes.teamId ?? null) : undefined
			if (teamId) {
				await requireEntityInOperation(
					db.select().from(teams).where(eq(teams.id, teamId)),
					existing.operationId,
				)
			}
			const nextChanges =
				teamId !== undefined && teamId !== existing.teamId
					? {
							...changes,
							position: nextPosition(
								(
									await db
										.select({ position: assets.position })
										.from(assets)
										.where(
											and(
												eq(assets.operationId, existing.operationId),
												teamId ? eq(assets.teamId, teamId) : isNull(assets.teamId),
											),
										)
								).map((row) => row.position),
							),
						}
					: changes
			await db.update(assets).set(nextChanges).where(eq(assets.id, id))

			const [row] = await db.select().from(assets).where(eq(assets.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })

			await logAssetUpdate(existing, row, changes, ctx.session.user.id)
			emitAssetUpdated(row)
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await requireAssetEditScope(ctx.session, input.id)
			await freeTourOf(existing.id, ctx.session.user.id, 'Moyen retiré')
			await db.transaction((tx) => deleteAsset(tx, input.id))

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSET_DELETED',
				description: `${existing.name} supprimé.`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: existing.id,
				targetLabel: existing.name,
			})
			emitAssetDeleted(existing.operationId, existing.id)
		}),

	// Archive a `temporary` Moyen (the last User left it and it carries
	// History) instead of deleting it: a cascade delete would destroy its retained
	// positions/POI history. Same Admin/Éditeur edit scope as delete; idempotent
	// (re-archiving just re-stamps `archivedAt`). Logged as an ASSET_UPDATED (no
	// dedicated code) and emitted as an asset.deleted so every client drops it
	// from the active Moyen list — the row itself stays for retention.
	archive: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(assetSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireAssetEditScope(ctx.session, input.id)
			await freeTourOf(existing.id, ctx.session.user.id, 'Moyen retiré')
			await db.update(assets).set({ archivedAt: new Date() }).where(eq(assets.id, input.id))
			const [row] = await db.select().from(assets).where(eq(assets.id, input.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSET_UPDATED',
				description: `${existing.name} archivé (Moyen temporaire).`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: existing.id,
				targetLabel: existing.name,
			})
			emitAssetDeleted(existing.operationId, existing.id)
			return row
		}),

	// Self-service status change — a User changes only the `statusId` of the
	// Asset they're currently assigned to, bypassing requireOperationEditScope's
	// Admin/Éditeur gate entirely. Deliberately narrower than `update`: resolves the
	// target Asset from the caller's own active Assignment (never takes an assetId
	// input), so there's no way to touch a status other than your own crew's. Excludes
	// Observateur — that role is read-only by definition (§2.3.4) even though nothing
	// in the Assignment model itself would prevent an Observateur from being assigned
	// to an Asset in practice.
	setMyStatus: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), statusId: z.string().uuid() }))
		.output(assetSchema)
		.mutation(async ({ ctx, input }) => {
			// ACTEUR: Membre parity on changing one's own Moyen status.
			await requireOperationRole(ctx.session, input.operationId, [
				'ADMIN',
				'EDITOR',
				'MEMBER',
				'ACTEUR',
			])

			const [active] = await db
				.select()
				.from(assignments)
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						eq(assignments.userId, ctx.session.user.id),
						isNull(assignments.endedAt),
					),
				)
			if (!active) throw new TRPCError({ code: 'FORBIDDEN' })

			const [status] = await db
				.select()
				.from(assetStatusDefinitions)
				.where(eq(assetStatusDefinitions.id, input.statusId))
			if (!status || status.operationId !== input.operationId) {
				throw new TRPCError({ code: 'BAD_REQUEST' })
			}

			const row = await updateReturning(
				db
					.update(assets)
					.set({ statusId: input.statusId })
					.where(eq(assets.id, active.assetId))
					.returning(),
			)

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSET_STATUS_CHANGED',
				// Label null = "not customized": the Journal writes the
				// French default name, never the raw code. Same helper as `update` above.
				description: `${row.name} → ${assetStatusJournalLabel(status)}.`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: row.id,
				targetLabel: row.name,
				newStatusCode: status.code ?? undefined,
			})
			await applyStatusToTour(row.id, ctx.session.user.id)
			// A self-service Status change is still an Asset update to every
			// observer (App PC Équipes panel, other field crew's roster), so it emits
			// the same `asset.updated` as `update` above, not a distinct event.
			emitAssetUpdated(row)
			return row
		}),
})
