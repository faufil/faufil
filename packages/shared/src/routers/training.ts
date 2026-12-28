// Training Operations created by an Application through `/v1`, for the
// person who authorized it. Only `/v1` sets `ctx.application`, so the apps and the Agents
// never reach these procedures. The content (types, Teams, Moyens, POI, Zones, layers)
// goes through the usual procedures; this router keeps what is proper to training: which
// Application created which Operation, its limits, and the Personnages.
import {
	and,
	authMembers,
	db,
	eq,
	inArray,
	ne,
	operationMembers,
	operations,
	organizations,
	sql,
	trainingCharacters,
	trainingOperations,
	users,
} from '@faufil/db'
import {
	type OrganizationRole,
	TRAINING_CHARACTERS_MAX,
	addTrainingCharacterInputSchema,
	generateId,
	startTrainingOperationInputSchema,
	trainingCharacterEmail,
	trainingOperationIdInputSchema,
	trainingOrganizationSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOrgRole, requireOperationRole } from '../authorization'
import { findLiveOrganization, isLiveOrganization } from '../live-organization'
import { logOperationMemberEvent } from '../operation-member-add'
import {
	calledByApplicationProcedure,
	requireOwnTrainingOperation,
} from '../training-operation-access'
import { router } from '../trpc'
import { trainingPlayProcedures } from './training-play'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const TRAINING_ROLES: OrganizationRole[] = ['ADMIN', 'EDITOR']

// One open training Operation at a time, per person and per Application.
async function openTrainingOperation(
	executor: typeof db | Transaction,
	userId: string,
	clientId: string,
	except?: string,
) {
	const [row] = await executor
		.select({ operationId: trainingOperations.operationId })
		.from(trainingOperations)
		.innerJoin(operations, eq(operations.id, trainingOperations.operationId))
		.where(
			and(
				eq(trainingOperations.createdByUserId, userId),
				eq(trainingOperations.clientId, clientId),
				ne(operations.status, 'CLOSED'),
				except ? ne(operations.id, except) : undefined,
			),
		)
		.limit(1)
	return row ?? null
}

function alreadyOpen(): never {
	throw new TRPCError({
		code: 'CONFLICT',
		message: 'This Application already has an open training Operation for this person.',
	})
}

// Serializes the writes that check a limit before inserting, per key.
async function lock(tx: Transaction, key: string): Promise<void> {
	await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`training:${key}`}))`)
}

export const trainingRouter = router({
	...trainingPlayProcedures,
	// Where the person may create a training Operation: Admin or Editor, never `TRIAL`.
	organizations: calledByApplicationProcedure
		.input(z.object({}))
		.output(z.array(trainingOrganizationSchema))
		.query(({ ctx }) =>
			db
				.select({ id: organizations.id, name: organizations.name, tag: organizations.tag })
				.from(authMembers)
				.innerJoin(
					organizations,
					eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
				)
				.where(
					and(
						eq(authMembers.userId, ctx.session.user.id),
						eq(authMembers.membershipStatus, 'ACTIVE'),
						inArray(authMembers.organizationRole, TRAINING_ROLES),
						ne(organizations.tier, 'TRIAL'),
						isLiveOrganization,
					),
				)
				.orderBy(organizations.name),
		),

	// Checked before anything is created, so a refusal leaves nothing and says why.
	checkStart: calledByApplicationProcedure
		.input(startTrainingOperationInputSchema)
		.output(z.void())
		.query(async ({ ctx, input }) => {
			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) {
				throw new TRPCError({ code: 'NOT_FOUND', message: 'Organization not found.' })
			}
			const role = await getOrgRole(ctx.session, input.organizationId)
			if (!role || !TRAINING_ROLES.includes(role)) {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message:
						'Only an Admin or an Editor of the Organization can create a training Operation.',
				})
			}
			if (organization.tier === 'TRIAL') {
				throw new TRPCError({
					code: 'FORBIDDEN',
					message: 'A trial Organization cannot create training Operations.',
				})
			}
			const open = await openTrainingOperation(db, ctx.session.user.id, ctx.application.clientId)
			if (open) alreadyOpen()
		}),

	// Ties a TRAINING Operation the person just created, as its Admin, to the Application.
	register: calledByApplicationProcedure
		.input(trainingOperationIdInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN'])
			const userId = ctx.session.user.id
			const { clientId } = ctx.application
			await db.transaction(async (tx) => {
				await lock(tx, `${userId}:${clientId}`)
				const [operation] = await tx
					.select({ type: operations.type })
					.from(operations)
					.where(eq(operations.id, input.operationId))
				if (operation?.type !== 'TRAINING') {
					throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a training Operation.' })
				}
				if (await openTrainingOperation(tx, userId, clientId, input.operationId)) alreadyOpen()
				await tx
					.insert(trainingOperations)
					.values({ operationId: input.operationId, clientId, createdByUserId: userId })
			})
		}),

	// A Personnage. An account with no login, no Organization, a Member of
	// this one Operation; the caller then assigns it to its Moyen.
	addCharacter: calledByApplicationProcedure
		.input(addTrainingCharacterInputSchema)
		.output(z.object({ userId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const userId = generateId()
			await db.transaction(async (tx) => {
				const operation = await requireOwnTrainingOperation(
					tx,
					input.operationId,
					ctx.session.user.id,
					ctx.application.clientId,
				)
				if (operation.status === 'CLOSED') {
					throw new TRPCError({ code: 'BAD_REQUEST', message: 'The Operation is closed.' })
				}
				await lock(tx, input.operationId)
				const existing = await tx
					.select({ userId: trainingCharacters.userId })
					.from(trainingCharacters)
					.where(eq(trainingCharacters.operationId, input.operationId))
				if (existing.length >= TRAINING_CHARACTERS_MAX) {
					throw new TRPCError({
						code: 'BAD_REQUEST',
						message: `A training Operation has at most ${TRAINING_CHARACTERS_MAX} characters.`,
					})
				}
				const now = new Date()
				await tx.insert(users).values({
					id: userId,
					name: input.name,
					email: trainingCharacterEmail(userId),
					emailVerified: false,
					createdAt: now,
					updatedAt: now,
				})
				await tx.insert(trainingCharacters).values({ userId, operationId: input.operationId })
				await tx.insert(operationMembers).values({
					id: generateId(),
					operationId: input.operationId,
					userId,
					organizationId: operation.organizationId,
					role: 'MEMBER',
				})
			})
			await logOperationMemberEvent('OPERATION_MEMBER_ADDED', ctx.session.user.id, {
				operationId: input.operationId,
				userId,
			})
			return { userId }
		}),
})
