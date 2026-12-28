import { and, db, eq, operationOrganizations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

// An invitation or a join link names an Organization that takes part in the Operation.
export async function requireParticipatingOrganization(
	operationId: string,
	organizationId: string | undefined,
): Promise<void> {
	if (!organizationId) return
	const [participation] = await db
		.select({ id: operationOrganizations.id })
		.from(operationOrganizations)
		.where(
			and(
				eq(operationOrganizations.operationId, operationId),
				eq(operationOrganizations.organizationId, organizationId),
			),
		)
	if (!participation) {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Organization does not participate in this Operation',
		})
	}
}
