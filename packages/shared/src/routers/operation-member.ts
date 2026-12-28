import {
	agents,
	and,
	authMembers,
	db,
	eq,
	inArray,
	ne,
	operationMembers,
	operationOrganizations,
	operationPublicLinks,
	operations,
	sql,
	users,
} from '@faufil/db'
import {
	operationMemberSchema,
	operationRoleSchema,
	operationSchema,
	operationStatsSchema,
	organizationRoleSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import {
	getOperationRole,
	getOrgRole,
	isInstanceManager,
	requireOperationMembership,
} from '../authorization'
import { addExistingOperationMember, logOperationMemberEvent } from '../operation-member-add'
import { findOperationMember } from '../operation-member-lookup'
import { requireCanManageOperationMember } from '../operation-member-permission'
import { removeOperationMember } from '../operation-member-removal'
import { selfPromoteWithJournal, updateRoleWithJournal } from '../operation-member-role-journal'
import { trialFieldSchema, trialOwnerPredicate } from '../operation-trial'
import { withUserImage } from '../profile-image'
import { assertTrialParticipantCapacity } from '../trial-participant-capacity'
import { protectedProcedure, router } from '../trpc'
import { withAgentOrganizationRoles } from './member-agent-details'
import { isPublicLinkServiceUser } from './message-attachment-rows'
import { attachOperationStats, derivePerimeter } from './operation-stats'

const memberOutputSchema = operationMemberSchema.extend({
	userEmail: z.string(),
	userName: z.string(),
	userImage: z.string().nullable(),
	// True for the service account of an Operation public link (never crew).
	isPublicLinkService: z.boolean(),
	isAgent: z.boolean(),
	agentOrganizationRole: organizationRoleSchema.nullable(), // In place of its address
})

export const operationMemberRouter = router({
	// Gated by `requireOperationMembership`. The "matches team.list/
	// asset.list's existing precedent of unrestricted read access" this used to
	// cite was itself the bug (this list carries every member's email) — and it
	// was the root of that precedent chain: assignment.listActive and
	// poi-assignment.listForPoi/listActive cited THIS comment.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(memberOutputSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const hideImages = await isPublicLinkServiceUser(ctx.session.user.id)
			const rows = await db
				.select({
					id: operationMembers.id,
					operationId: operationMembers.operationId,
					userId: operationMembers.userId,
					organizationId: operationMembers.organizationId,
					role: operationMembers.role,
					createdAt: operationMembers.createdAt,
					updatedAt: operationMembers.updatedAt,
					userEmail: users.email,
					userName: users.name,
					userImage: users.image,
					isPublicLinkService: sql<boolean>`${operationPublicLinks.id} is not null`,
					isAgent: sql<boolean>`${agents.userId} is not null`,
				})
				.from(operationMembers)
				.innerJoin(users, eq(users.id, operationMembers.userId))
				.leftJoin(
					operationPublicLinks,
					eq(operationPublicLinks.serviceUserId, operationMembers.userId),
				)
				.leftJoin(agents, eq(agents.userId, operationMembers.userId))
				.where(eq(operationMembers.operationId, input.operationId))
			return withAgentOrganizationRoles(rows.map((row) => withUserImage(row, hideImages)))
		}),

	// An Organization Admin/Editor can grant themselves any Operation
	// Role, up to Admin, if their Organization owns the Operation; capped at
	// Editor if their Organization only participates.
	selfPromote: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				organizationId: z.string().uuid(),
				role: operationRoleSchema,
			}),
		)
		.output(operationMemberSchema)
		.mutation(async ({ ctx, input }) => {
			const [operation] = await db
				.select()
				.from(operations)
				.where(eq(operations.id, input.operationId))
			if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })

			const orgRole = await getOrgRole(ctx.session, input.organizationId)
			if (orgRole !== 'ADMIN' && orgRole !== 'EDITOR') throw new TRPCError({ code: 'FORBIDDEN' })

			const [participation] = await db
				.select()
				.from(operationOrganizations)
				.where(
					and(
						eq(operationOrganizations.operationId, input.operationId),
						eq(operationOrganizations.organizationId, input.organizationId),
					),
				)
			if (!participation) {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message: 'Organization does not participate in this Operation',
				})
			}

			if (input.role === 'ADMIN' && operation.owningOrganizationId !== input.organizationId) {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message: 'Only the owning Organization can self-promote to Admin',
				})
			}

			await assertTrialParticipantCapacity(input.operationId, {
				role: input.role,
				userId: ctx.session.user.id,
			})

			return selfPromoteWithJournal({ ...input, userId: ctx.session.user.id })
		}),

	// Only the role changes — moving a member to a different organizationId is
	// a remove + re-invite, not an update (§2.3.4's scope is fixed at accept time).
	updateRole: protectedProcedure
		.input(
			z.object({ operationId: z.string().uuid(), userId: z.string(), role: operationRoleSchema }),
		)
		.output(operationMemberSchema)
		.mutation(async ({ ctx, input }) => {
			const target = await findOperationMember(input.operationId, input.userId)
			if (!target) throw new TRPCError({ code: 'NOT_FOUND' })

			await requireCanManageOperationMember(
				ctx.session,
				input.operationId,
				target.organizationId,
				target.role,
				input.role,
			)
			return updateRoleWithJournal(ctx.session.user.id, target, input.role)
		}),

	remove: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), userId: z.string() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const target = await findOperationMember(input.operationId, input.userId)
			if (!target) throw new TRPCError({ code: 'NOT_FOUND' })

			await requireCanManageOperationMember(
				ctx.session,
				input.operationId,
				target.organizationId,
				target.role,
			)
			await removeOperationMember(ctx.session.user.id, target)
			await logOperationMemberEvent('OPERATION_MEMBER_REMOVED', ctx.session.user.id, target)
		}),

	// See addExistingOperationMember.
	addExisting: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				userId: z.string(),
				role: operationRoleSchema.optional(),
			}),
		)
		.output(operationMemberSchema)
		.mutation(({ ctx, input }) => addExistingOperationMember(ctx.session, input)),

	// Active Operations the current user belongs to, across all Organizations —
	// "Mes Opérations" page. Returns the same Operation summary shape as
	// operation.list (see attachOperationStats) so both pages render the same
	// OperationCard component.
	listMine: protectedProcedure
		.output(
			z.array(
				z.object({
					id: z.string(),
					role: operationRoleSchema,
					operation: operationSchema.merge(operationStatsSchema),
					...trialFieldSchema, // The owning Organization is on the TRIAL tier
				}),
			),
		)
		.query(async ({ ctx }) => {
			const rows = await db
				.select({
					membershipId: operationMembers.id,
					role: operationMembers.role,
					id: operations.id,
					name: operations.name,
					owningOrganizationId: operations.owningOrganizationId,
					pendingOwnerOrganizationId: operations.pendingOwnerOrganizationId,
					status: operations.status,
					type: operations.type,
					selfServiceAssetChangeEnabled: operations.selfServiceAssetChangeEnabled,
					fieldRepliesEnabled: operations.fieldRepliesEnabled,
					sosEnabled: operations.sosEnabled,
					soloOutingEnabled: operations.soloOutingEnabled,
					soloCheckInIntervalMinutes: operations.soloCheckInIntervalMinutes,
					soloGraceMinutes: operations.soloGraceMinutes,
					soloSignalLostMinutes: operations.soloSignalLostMinutes,
					soloNoMovementEnabled: operations.soloNoMovementEnabled,
					soloNoMovementMinutes: operations.soloNoMovementMinutes,
					batteryLowThresholdPercent: operations.batteryLowThresholdPercent,
					fieldPoiCreationEnabled: operations.fieldPoiCreationEnabled,
					fieldPoiSelfAssignmentEnabled: operations.fieldPoiSelfAssignmentEnabled,
					fieldTourReorderEnabled: operations.fieldTourReorderEnabled,
					tourAutoAdvanceEnabled: operations.tourAutoAdvanceEnabled,
					dangerousPoiAvoidanceRadiusMeters: operations.dangerousPoiAvoidanceRadiusMeters,
					// Flat on the row, nested into `perimeter` below (same
					// shaping as operation.ts's own toOperationOutput).
					perimeterWest: operations.perimeterWest,
					perimeterSouth: operations.perimeterSouth,
					perimeterEast: operations.perimeterEast,
					perimeterNorth: operations.perimeterNorth,
					activatedAt: operations.activatedAt,
					plannedEndAt: operations.plannedEndAt,
					closedAt: operations.closedAt,
					createdAt: operations.createdAt,
					updatedAt: operations.updatedAt,
				})
				.from(operationMembers)
				.innerJoin(operations, eq(operations.id, operationMembers.operationId))
				.where(eq(operationMembers.userId, ctx.session.user.id))

			const withStats = await attachOperationStats(
				rows.map(({ perimeterWest, perimeterSouth, perimeterEast, perimeterNorth, ...rest }) => ({
					...rest,
					perimeter: derivePerimeter({
						perimeterWest,
						perimeterSouth,
						perimeterEast,
						perimeterNorth,
					}),
				})),
			)
			const isTrial = await trialOwnerPredicate(rows.map((row) => row.owningOrganizationId))
			return withStats.map(({ membershipId, role, ...operation }) => ({
				id: membershipId,
				role,
				operation,
				trial: isTrial(operation.owningOrganizationId),
			}))
		}),

	// The caller's Operation Role on the one Operation on screen (App Terrain's
	// POI creation and « M'assigner »), cheaper than `listMine` above.
	myRole: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(operationRoleSchema.nullable())
		.query(({ ctx, input }) => getOperationRole(ctx.session, input.operationId)),

	// The App PC access gate, evaluated once at login (globally, not
	// per-Operation): App PC is a field-only door for an account that carries no
	// responsibility above the field. Server-authoritative: the client
	// `beforeLoad` guard redirects to the blocking screen on `hasAccess: false`, and
	// can't fake this answer.
	//
	// The gate originally read `operation_members` alone, which locked out
	// every account that legitimately has no Operation *yet*: the first admin of a
	// fresh instance (`setup.createFirstAdmin`) and any org provisioned
	// by `pnpm provision:org` are ADMIN of an Organization with zero Operations, and
	// Operations are created *from the App PC* — a chicken-and-egg that reopened the
	// dead end this gate exists to close. The gate now opens on any one of three
	// independent doors, checked cheapest-first and short-circuited:
	//   1. a non-ACTEUR role on at least one Operation (the original rule);
	//   2. ADMIN or EDITOR of at least one Organization (an EDITOR's whole server-side
	//      permission set — create an Operation, invite members, edit the Org and its
	//      Tracker/Type/Status catalogs — is only ever exercised from the App PC, so
	//      blocking them would leave those rights unusable);
	//   3. Instance Manager (they need `/instance-admin` regardless of any membership).
	// MEMBER stays out: it is the Organization Role with no write power, and a
	// purely-field account must not open the App PC — that intent is preserved.
	commandAccess: protectedProcedure
		.output(z.object({ hasAccess: z.boolean() }))
		.query(async ({ ctx }) => {
			const [operationRow] = await db
				.select({ id: operationMembers.id })
				.from(operationMembers)
				.where(
					and(
						eq(operationMembers.userId, ctx.session.user.id),
						ne(operationMembers.role, 'ACTEUR'),
					),
				)
				.limit(1)
			if (operationRow) return { hasAccess: true }

			const [orgRow] = await db
				.select({ id: authMembers.id })
				.from(authMembers)
				.where(
					and(
						eq(authMembers.userId, ctx.session.user.id),
						eq(authMembers.membershipStatus, 'ACTIVE'),
						inArray(authMembers.organizationRole, ['ADMIN', 'EDITOR']),
					),
				)
				.limit(1)
			if (orgRow) return { hasAccess: true }

			return { hasAccess: await isInstanceManager(ctx.session) }
		}),
})
