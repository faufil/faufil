// The doors of « Reprendre des moyens » and « Importer des moyens »:
// edit scope on the current Operation for an Organization that takes part in it, and
// an Operation still open.

import { and, db, eq, operationOrganizations, operations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { requireOperationEditScope } from './authorization'

type Session = Parameters<typeof requireOperationEditScope>[0]

// Edit scope on the current Operation, for an Organization that takes part in it.
export async function requireCopyTarget(
	session: Session,
	operationId: string,
	organizationId: string,
) {
	await requireOperationEditScope(session, operationId, organizationId)
	const [participating] = await db
		.select({ id: operationOrganizations.id })
		.from(operationOrganizations)
		.where(
			and(
				eq(operationOrganizations.operationId, operationId),
				eq(operationOrganizations.organizationId, organizationId),
			),
		)
	if (!participating) throw new TRPCError({ code: 'FORBIDDEN' })
}

export async function requireOpenOperation(operationId: string) {
	const [operation] = await db
		.select({ status: operations.status })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (operation.status === 'CLOSED') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'This Operation is closed' })
	}
}
