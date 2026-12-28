import type { OperationRole } from '@faufil/domain'

import { requireOperationRole } from '../authorization'
import { requireOpenOperation } from '../require-open-operation'
import type { Context } from '../trpc-context'

// Not for the Observateur, so a visitor cannot make ORS
// compute without a limit; and not on a closed Operation.
const MEASURE_ROLES: OperationRole[] = ['ADMIN', 'EDITOR', 'MEMBER', 'ACTEUR']

export async function requireMeasureAccess(
	session: NonNullable<Context['session']>,
	operationId: string,
) {
	await requireOperationRole(session, operationId, MEASURE_ROLES)
	await requireOpenOperation(operationId)
}
