// À l'essai, une Opération à la fois, autant qu'on veut à la suite.
import { and, eq, ne, operations, organizations } from '@faufil/db'
import { TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import type { Transaction } from './live-organization'

// `operation.create`: runs inside the creation transaction, after a lock on the
// Organization row: two simultaneous creations queue on that lock, and the second one sees
// the first one's Operation. Only a TRIAL row is locked, so a FREE or PAID Organization
// creating several Operations at once never waits on it.
export async function assertTrialMayCreateOperation(
	tx: Transaction,
	organizationId: string,
): Promise<void> {
	const trialRow = () =>
		tx
			.select({ id: organizations.id })
			.from(organizations)
			.where(and(eq(organizations.id, organizationId), eq(organizations.tier, 'TRIAL')))
	if ((await trialRow()).length === 0) return
	// Re-read under the lock: the Tier may have left TRIAL meanwhile.
	if ((await trialRow().for('update')).length === 0) return
	const [notClosed] = await tx
		.select({ id: operations.id })
		.from(operations)
		.where(
			and(eq(operations.owningOrganizationId, organizationId), ne(operations.status, 'CLOSED')),
		)
		.limit(1)
	if (notClosed) {
		throw new TRPCError({ code: 'FORBIDDEN', message: TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE })
	}
}
