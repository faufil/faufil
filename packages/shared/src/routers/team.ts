import { asc, db, eq, teams } from '@faufil/db'
import {
	createTeamInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderTeamsInputSchema,
	teamSchema,
	updateTeamInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import {
	requireOperationEditScope,
	requireOperationEditScopeForOrganizations,
	requireOperationMembership,
} from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalUpdated } from '../operation-object-journal'
import { requireParticipatingOrganization } from '../participating-organization'
import { emitTeamCreated, emitTeamDeleted, emitTeamUpdated } from '../realtime-events'
import { protectedProcedure, router } from '../trpc'

async function requireTeamEditScope(
	session: Parameters<typeof requireOperationEditScope>[0],
	teamId: string,
) {
	const [existing] = await db.select().from(teams).where(eq(teams.id, teamId))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	await requireOperationEditScope(session, existing.operationId, existing.organizationId)
	return existing
}

export const teamRouter = router({
	create: protectedProcedure
		.input(createTeamInputSchema)
		.output(teamSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationEditScope(ctx.session, input.operationId, input.organizationId)
			// The Organization must take part in the Operation, even for an Admin.
			await requireParticipatingOrganization(input.operationId, input.organizationId)

			// A new Team lands at the end of the Operation's list.
			const existing = await db
				.select({ position: teams.position })
				.from(teams)
				.where(eq(teams.operationId, input.operationId))

			const row = await insertReturning(
				db
					.insert(teams)
					.values({
						id: generateId(),
						name: input.name,
						operationId: input.operationId,
						organizationId: input.organizationId,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)
			emitTeamCreated(row)
			return journalCreated(ctx.session.user.id, 'team', row)
		}),

	// Sorted server-side with a stable tie-break.
	//
	// `operationId` used to be optional, and omitting it returned every
	// Team on the instance, cross-Operation; no caller in apps/command/
	// apps/field ever did, so this closes an unused, unscoped door rather than
	// a real code path.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(teamSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return db
				.select()
				.from(teams)
				.where(eq(teams.operationId, input.operationId))
				.orderBy(asc(teams.position), asc(teams.createdAt), asc(teams.id))
		}),

	// The complete ordered list of a single Operation's
	// Team ids, renumbered 0..n-1 in one transaction. Same contract as the Type
	// catalogs' own `reorder` (see asset-type.ts). Gated by
	// `requireOperationEditScopeForOrganizations` — same permission boundary as
	// every other write mutation in this router, generalized: the
	// périmètre can span every participating Organization's Teams at once in a
	// multi-org Operation, so every distinct organizationId present must clear the
	// Éditeur-owns-this-Organization check; an Operation Role is not enough.
	reorder: protectedProcedure
		.input(reorderTeamsInputSchema)
		.output(z.array(teamSchema))
		.mutation(async ({ ctx, input }) => {
			const scope = await db
				.select({ id: teams.id, organizationId: teams.organizationId })
				.from(teams)
				.where(eq(teams.operationId, input.operationId))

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
					await tx.update(teams).set({ position }).where(eq(teams.id, id))
				}
			})

			const reordered = await db
				.select()
				.from(teams)
				.where(eq(teams.operationId, input.operationId))
				.orderBy(asc(teams.position), asc(teams.createdAt), asc(teams.id))
			for (const row of reordered) emitTeamUpdated(row)
			return reordered
		}),

	get: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(teamSchema.nullable())
		.query(async ({ ctx, input }) => {
			const [row] = await db.select().from(teams).where(eq(teams.id, input.id))
			if (!row) return null
			await requireOperationMembership(ctx.session, row.operationId)
			return row
		}),

	update: protectedProcedure
		.input(updateTeamInputSchema)
		.output(teamSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireTeamEditScope(ctx.session, input.id)
			const row = await updateReturning(
				db.update(teams).set({ name: input.name }).where(eq(teams.id, input.id)).returning(),
			)
			emitTeamUpdated(row)
			return journalUpdated(ctx.session.user.id, 'team', existing, row, { name: input.name })
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await requireTeamEditScope(ctx.session, input.id)
			await db.delete(teams).where(eq(teams.id, input.id))
			emitTeamDeleted(existing.operationId, existing.id)
			journalDeleted(ctx.session.user.id, 'team', existing)
		}),
})
