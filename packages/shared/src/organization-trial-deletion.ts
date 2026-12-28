import { db, eq, operations } from '@faufil/db'

import { trialOrganizationDeletionDate } from './trial-organization-retention'

// The date `sweepExpiredTrialOrganizations` will delete this Organization,
// read for its members on the Opérations page: the same value the Administration
// d'instance shows. No query outside the trial.
export async function findTrialOrganizationDeletionDate(
	organizationId: string,
	tier: string,
): Promise<Date | null> {
	if (tier !== 'TRIAL') return null
	const ops = await db
		.select({ status: operations.status, closedAt: operations.closedAt })
		.from(operations)
		.where(eq(operations.owningOrganizationId, organizationId))
	return trialOrganizationDeletionDate(tier, ops)
}
