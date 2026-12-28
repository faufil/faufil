// « fin prévue » d'une Opération (`operations.plannedEndAt`, `null` = aucune).
// Seule l'Organisation `TRIAL` en pose une (activatedAt + 24 h). La clôture
// automatique est externe : `apps/api/scripts/sweep-operations-past-planned-end.ts`.
import { and, db, eq, isNotNull, lte, operations, organizations } from '@faufil/db'
import { TRIAL_OPERATION_DURATION_MS } from '@faufil/domain'

import { TRPCError } from '@trpc/server'

import { endSoloOutingsOfOperation } from './solo-outing-end'
import { logSystemEvent } from './system-journal'

export async function getOrganizationTier(
	organizationId: string,
): Promise<(typeof organizations.$inferSelect)['tier'] | null> {
	const [row] = await db
		.select({ tier: organizations.tier })
		.from(organizations)
		.where(eq(organizations.id, organizationId))
	return row?.tier ?? null
}

// `operation.update`: a trial Operation is never reopened; returns the planned end
// to stamp when this update is its very first opening (`activatedAt` set), else
// undefined.
export async function trialPlannedEndForUpdate(
	existing: { owningOrganizationId: string | null; status: string },
	newStatus: string | undefined,
	activatedAt: Date | undefined,
): Promise<Date | undefined> {
	if (!existing.owningOrganizationId) return undefined
	if ((await getOrganizationTier(existing.owningOrganizationId)) !== 'TRIAL') return undefined
	if (existing.status === 'CLOSED' && newStatus !== undefined && newStatus !== 'CLOSED') {
		throw new TRPCError({ code: 'FORBIDDEN', message: 'A trial Operation cannot be reopened' })
	}
	return activatedAt ? new Date(activatedAt.getTime() + TRIAL_OPERATION_DURATION_MS) : undefined
}

export interface SweepOperationsPastPlannedEndResult {
	closed: number
}

// Closes every ACTIVE Operation whose `plannedEndAt` has passed, through the same writes
// as a manual `operation.update` to CLOSED (status, `closedAt`, the Journal entry, the
// Sorties en solo ended). Position reception stops once the status leaves ACTIVE.
// The status guard in the UPDATE keeps a concurrent manual closure from running twice.
export async function sweepOperationsPastPlannedEnd(
	now: Date = new Date(),
): Promise<SweepOperationsPastPlannedEndResult> {
	const due = await db
		.select({ id: operations.id })
		.from(operations)
		.where(
			and(
				eq(operations.status, 'ACTIVE'),
				isNotNull(operations.plannedEndAt),
				lte(operations.plannedEndAt, now),
			),
		)
	let closed = 0
	for (const { id } of due) {
		const updated = await db
			.update(operations)
			.set({ status: 'CLOSED', closedAt: now })
			.where(and(eq(operations.id, id), eq(operations.status, 'ACTIVE')))
			.returning({ id: operations.id })
		if (updated.length === 0) continue
		closed += 1
		await logSystemEvent({
			operationId: id,
			actorId: null,
			code: 'OPERATION_STATUS_CHANGED',
			description: 'Statut : Ouverte → Clôturée (fin prévue atteinte).',
			visibility: 'OPERATION',
		})
		await endSoloOutingsOfOperation(id, null, now)
	}
	return { closed }
}
