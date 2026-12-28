// The Organisation that owns an Operation sets how long the
// Position estimée lasts there. A Politique d'Organisation like the retention window, in
// its own module (organization.ts and position.ts are at their size limit), merged into
// the `organization` and `position` routers.
import { db, eq, operations, organizations } from '@faufil/db'
import {
	type PositionEstimatePolicy,
	positionEstimateMinutesByProfile,
	positionEstimateMinutesSchema,
	positionEstimatePolicySchema,
	resolvePositionEstimateMinutes,
	updatePositionEstimatePolicyInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOrgRole } from '../authorization'
import { canReadOrganization } from '../organization-access'
import { logOrganizationAuditEvent } from '../organization-audit-log'
import { protectedProcedure, router } from '../trpc'

const policyColumns = {
	estimateVehicleMinutes: organizations.estimateVehicleMinutes,
	estimatePedestrianMinutes: organizations.estimatePedestrianMinutes,
}

async function readPolicy(organizationId: string): Promise<PositionEstimatePolicy | null> {
	const [row] = await db
		.select(policyColumns)
		.from(organizations)
		.where(eq(organizations.id, organizationId))
	return row ?? null
}

// The durations of an Operation: those of its owning Organisation, the defaults without one.
export async function positionEstimateMinutesForOperation(operationId: string) {
	const [row] = await db
		.select(policyColumns)
		.from(operations)
		.innerJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.where(eq(operations.id, operationId))
	return resolvePositionEstimateMinutes(row)
}

// The same, per Asset Type profile, as `isPositionEstimable` reads it.
export async function estimateMaxMinutesByProfile(operationId: string) {
	return positionEstimateMinutesByProfile(await positionEstimateMinutesForOperation(operationId))
}

// The audit line names both sides of the change.
function describeMinutes(minutes: number | null): string {
	return minutes === null ? 'par défaut' : `${minutes} min`
}

function describeChange(before: PositionEstimatePolicy, after: PositionEstimatePolicy): string {
	const parts = [
		['véhicules', before.estimateVehicleMinutes, after.estimateVehicleMinutes],
		['à pied', before.estimatePedestrianMinutes, after.estimatePedestrianMinutes],
	] as const
	const changed = parts
		.filter(([, from, to]) => from !== to)
		.map(([label, from, to]) => `${label} ${describeMinutes(from)} → ${describeMinutes(to)}`)
	return `Durée de la Position estimée modifiée : ${changed.join(', ')}`
}

export const organizationPositionEstimateRouter = router({
	// Read by anyone who can read the Organisation; `null` values are the defaults.
	positionEstimatePolicy: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(positionEstimatePolicySchema.nullable())
		.query(async ({ ctx, input }) => {
			if (!(await canReadOrganization(ctx.session, input.id))) return null
			return readPolicy(input.id)
		}),

	// Admin only, like the retention window; journalized (déc. 5).
	updatePositionEstimatePolicy: protectedProcedure
		.input(updatePositionEstimatePolicyInputSchema)
		.output(positionEstimatePolicySchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['ADMIN'])
			const existing = await readPolicy(input.id)
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })

			const { id, ...policy } = input
			if (
				existing.estimateVehicleMinutes === policy.estimateVehicleMinutes &&
				existing.estimatePedestrianMinutes === policy.estimatePedestrianMinutes
			) {
				return existing
			}
			await db.update(organizations).set(policy).where(eq(organizations.id, id))
			await logOrganizationAuditEvent({
				organizationId: id,
				actorUserId: ctx.session.user.id,
				action: 'POSITION_ESTIMATE_POLICY_UPDATED',
				description: describeChange(existing, policy),
			})
			return policy
		}),
})

export const positionEstimateMinutesRouter = router({
	// What the map needs to stop the point fantôme when the server stops the zone.
	estimateMinutes: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(positionEstimateMinutesSchema)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return positionEstimateMinutesForOperation(input.operationId)
		}),
})
