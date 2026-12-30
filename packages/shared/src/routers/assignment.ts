import { and, assetTypes, assets, assignments, db, eq, isNull, sql, teams, users } from '@faufil/db'
import {
	assetTypeProfileSchema,
	assignmentSchema,
	changeMyAssetInputSchema,
	createAssignmentInputSchema,
	createMyAssetInputSchema,
	createTemporaryAssetForUserInputSchema,
	generateId,
	iconNameSchema,
	temporaryAssetCleanupSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { changeMyAsset } from '../asset-self-service-change'
import { createMyAsset } from '../asset-self-service-create'
import {
	SELF_SERVICE_ROLES,
	availableAssetForChangeSchema,
	listAvailableAssetsForChange,
	requireSelfServiceEnabled,
} from '../asset-self-service-list'
import {
	requireOperationEditScope,
	requireOperationMembership,
	requireOperationRole,
} from '../authorization'
import { insertReturning, requireEntityInOperation } from '../db-helpers'
import { requireAssignableUser } from '../operation-member-lookup'
import { requireParticipatingOrganization } from '../participating-organization'
import { withUserImage } from '../profile-image'
import { emitAssetCreated, emitAssignmentChanged } from '../realtime-events'
import { endActiveAssignment, lockPersonAssignment } from '../subject-locks'
import { logSystemEvent } from '../system-journal'
import { cleanupOrphanedTemporaryAsset, createTemporaryAssetForUserTx } from '../temporary-asset'
import { reportTemporaryAssetCleanup } from '../temporary-asset-report'
import { protectedProcedure, router } from '../trpc'
import { listMyOrganizationRosterProcedure } from './assignment-roster'
import { listMyOrganizationUncrewedAssetsProcedure } from './assignment-uncrewed'
import { isPublicLinkServiceUser } from './message-attachment-rows'

export const assignmentRouter = router({
	// Assigning crew is an edit action scoped to the Asset's organization, as Team/Asset writes.
	assign: protectedProcedure
		.input(createAssignmentInputSchema)
		// `temporaryAssetCleanup` reports what happened to the Moyen the User
		// just left, when that Moyen was a `temporary` one now with no crew.
		.output(
			assignmentSchema.extend({ temporaryAssetCleanup: temporaryAssetCleanupSchema.nullable() }),
		)
		.mutation(async ({ ctx, input }) => {
			// The dispatched Asset must belong to the Operation the caller named,
			// never merely exist: a well-formed but foreign assetId used to slip through
			// and get this Operation's status/notifications written onto another one's Moyen.
			const asset = await requireEntityInOperation(
				db.select().from(assets).where(eq(assets.id, input.assetId)),
				input.operationId,
			)
			await requireOperationEditScope(ctx.session, input.operationId, asset.organizationId)

			const result = await db.transaction(async (tx) => {
				// Two simultaneous gestures on this person run one after the other,
				// and membership is read under the lock a removal takes too.
				await lockPersonAssignment(tx, input.operationId, input.userId)
				await requireAssignableUser(input.operationId, input.userId)
				// The Moyen the User is leaving (if any), for the temporary Moyen cleanup once vacated.
				const previousAssetId = await endActiveAssignment(tx, input.operationId, input.userId)

				const id = generateId()
				const row = await insertReturning(
					tx
						.insert(assignments)
						.values({
							id,
							operationId: input.operationId,
							userId: input.userId,
							assetId: input.assetId,
						})
						.returning(),
				)

				const temporaryAssetCleanup =
					previousAssetId && previousAssetId !== input.assetId
						? await cleanupOrphanedTemporaryAsset(tx, previousAssetId)
						: null
				return { row, temporaryAssetCleanup }
			})

			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, input.userId))
			logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSIGNMENT_CHANGED',
				description: `${user?.name ?? input.userId} → ${asset.name}.`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: asset.id,
				targetLabel: asset.name,
			})
			emitAssignmentChanged({
				operationId: result.row.operationId,
				userId: result.row.userId,
				assetId: result.row.assetId,
			})
			reportTemporaryAssetCleanup(
				input.operationId,
				ctx.session.user.id,
				result.temporaryAssetCleanup,
			)
			return { ...result.row, temporaryAssetCleanup: result.temporaryAssetCleanup }
		}),

	// Dropping a User onto the "sans équipe" zone (`teamId: null`) or the
	// "ajouter à l'équipe" zone of any Team creates a `temporary` personal Asset
	// named after the User and assigns them to it — one transaction so a mid-way
	// failure can't leave an Asset with no Assignment or vice versa. `organizationId`/`operationId` come from
	// the input (the `teamId: null` case has no Team to derive them from) and are
	// re-checked here, same as asset.create — an Operation staff member creating an
	// Asset in the Operation's owning Organization.
	createTemporaryAssetForUser: protectedProcedure
		.input(createTemporaryAssetForUserInputSchema)
		.output(assignmentSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationEditScope(ctx.session, input.operationId, input.organizationId)
			// The Organization must take part in the Operation, even for an Admin.
			await requireParticipatingOrganization(input.operationId, input.organizationId)
			await requireAssignableUser(input.operationId, input.userId)

			// Shared with the join flow and « Créer mon moyen ».
			const result = await db.transaction((tx) =>
				createTemporaryAssetForUserTx(tx, {
					operationId: input.operationId,
					organizationId: input.organizationId,
					userId: input.userId,
					teamId: input.teamId,
				}),
			)

			logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSIGNMENT_CHANGED',
				description: result.teamName
					? `${result.asset.name} rejoint l'équipe ${result.teamName}.`
					: `${result.asset.name} ajouté sans équipe.`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: result.asset.id,
				targetLabel: result.asset.name,
			})
			// After commit: this one gesture both
			// creates an Asset (`asset.created`) and assigns the User (`assignment.changed`).
			emitAssetCreated(result.asset)
			emitAssignmentChanged({
				operationId: result.assignment.operationId,
				userId: result.assignment.userId,
				assetId: result.assignment.assetId,
			})
			return result.assignment
		}),

	unassign: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), userId: z.string() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [active] = await db
				.select()
				.from(assignments)
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						eq(assignments.userId, input.userId),
						isNull(assignments.endedAt),
					),
				)
			if (!active) return

			const [asset] = await db.select().from(assets).where(eq(assets.id, active.assetId))
			if (!asset) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationEditScope(ctx.session, input.operationId, asset.organizationId)

			// Only a still-active row is ended: of two close calls, the second
			// changes nothing and writes no second Journal entry.
			const ended = await db
				.update(assignments)
				.set({ endedAt: sql`now()` })
				.where(and(eq(assignments.id, active.id), isNull(assignments.endedAt)))
				.returning({ id: assignments.id })
			if (ended.length === 0) return

			const [user] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, input.userId))
			logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSIGNMENT_CHANGED',
				description: `${user?.name ?? input.userId} retiré de ${asset.name}.`,
				visibility: 'OPERATION',
				targetType: 'asset',
				targetId: asset.id,
				targetLabel: asset.name,
			})
			// `assetId` here is the Asset the User was just removed from — a consumer
			// only re-fetches the roster, so "which Asset" matters less than "this
			// User's assignment changed in this Operation".
			emitAssignmentChanged({
				operationId: input.operationId,
				userId: input.userId,
				assetId: active.assetId,
			})
		}),

	// The caller's own active assignment (App Terrain's Asset screen). No extra
	// authorization beyond being logged in: reading your own data.
	//
	// `teamId`/`teamName` — left join, not inner: an Asset's Team is
	// optional (CONTEXT.md), and this same row is what App Terrain's Messages
	// screen derives its "own Team" chat scope from live, re-polled like the
	// rest of this query rather than cached from assignment time.
	myCurrent: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			assignmentSchema
				.extend({
					assetName: z.string(),
					assetTypeName: z.string(),
					// The "mode" half of App Terrain's "Vous êtes affecté à
					// [Moyen] / [mode]" summary (CONTEXT.md's Asset Type Template) —
					// not previously selected here, only the Type's display name was.
					assetTypeProfile: assetTypeProfileSchema,
					// The Moi card's icon. Added field: older apps ignore it.
					assetTypeIcon: iconNameSchema,
					assetStatusId: z.string().uuid(),
					teamId: z.string().uuid().nullable(),
					teamName: z.string().nullable(),
				})
				.nullable(),
		)
		.query(async ({ ctx, input }) => {
			const [row] = await db
				.select({
					id: assignments.id,
					operationId: assignments.operationId,
					userId: assignments.userId,
					assetId: assignments.assetId,
					startedAt: assignments.startedAt,
					endedAt: assignments.endedAt,
					createdAt: assignments.createdAt,
					updatedAt: assignments.updatedAt,
					assetName: assets.name,
					assetTypeName: assetTypes.name,
					assetTypeProfile: assetTypes.profile,
					assetTypeIcon: assetTypes.icon,
					assetStatusId: assets.statusId,
					teamId: assets.teamId,
					teamName: teams.name,
				})
				.from(assignments)
				.innerJoin(assets, eq(assets.id, assignments.assetId))
				.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
				.leftJoin(teams, eq(teams.id, assets.teamId))
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						eq(assignments.userId, ctx.session.user.id),
						isNull(assignments.endedAt),
					),
				)
			// `assignments.userId` is nullable now (an anonymized history row
			// has none), but this query's WHERE pins it to the caller, so the value is
			// theirs by construction rather than merely non-null.
			return row ? { ...row, userId: ctx.session.user.id } : null
		}),

	// Gated by `requireOperationMembership`: without it, any logged-in
	// caller who knew an operationId read crew names and emails.
	listActive: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.array(
				assignmentSchema.extend({
					userName: z.string(),
					userImage: z.string().nullable(),
					userEmail: z.string(),
					assetName: z.string(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const rows = await db
				.select({
					id: assignments.id,
					operationId: assignments.operationId,
					userId: users.id,
					assetId: assignments.assetId,
					startedAt: assignments.startedAt,
					endedAt: assignments.endedAt,
					createdAt: assignments.createdAt,
					updatedAt: assignments.updatedAt,
					userName: users.name,
					userImage: users.image,
					userEmail: users.email,
					assetName: assets.name,
				})
				.from(assignments)
				.innerJoin(users, eq(users.id, assignments.userId))
				.innerJoin(assets, eq(assets.id, assignments.assetId))
				.where(and(eq(assignments.operationId, input.operationId), isNull(assignments.endedAt)))
			const hideImages = await isPublicLinkServiceUser(ctx.session.user.id)
			return rows.map((row) => withUserImage(row, hideImages))
		}),
	// App Terrain's « Sur le terrain »: its crews, then its Moyens nobody is on.
	listMyOrganizationRoster: listMyOrganizationRosterProcedure,
	listMyOrganizationUncrewedAssets: listMyOrganizationUncrewedAssetsProcedure,

	// App Terrain's Moyen sheet (asset-self-service-list.ts).
	listAvailableAssetsForChange: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(availableAssetForChangeSchema))
		.query(async ({ ctx, input }) => {
			// Open without an Assignment: the role floor gates it.
			await requireOperationRole(ctx.session, input.operationId, SELF_SERVICE_ROLES)
			await requireSelfServiceEnabled(input.operationId) // The list is refused too
			return listAvailableAssetsForChange(input.operationId, ctx.session.user.id)
		}),

	// The immediate self-service switch. Role floor and toggle checked
	// here; the rest lives in asset-self-service-change.ts.
	changeMine: protectedProcedure
		.input(changeMyAssetInputSchema)
		.output(
			assignmentSchema.extend({ temporaryAssetCleanup: temporaryAssetCleanupSchema.nullable() }),
		)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, SELF_SERVICE_ROLES)
			await requireSelfServiceEnabled(input.operationId)
			return changeMyAsset(input.operationId, ctx.session.user.id, input.assetId)
		}),

	// « Créer mon moyen », same gates as `changeMine` (asset-self-service-create.ts).
	createMine: protectedProcedure
		.input(createMyAssetInputSchema)
		.output(assignmentSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, SELF_SERVICE_ROLES)
			await requireSelfServiceEnabled(input.operationId)
			const { operationId, ...asset } = input
			return createMyAsset(operationId, ctx.session.user.id, asset)
		}),
})
