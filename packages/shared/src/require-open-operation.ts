import { db, eq, operations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import type { Tx } from './tour-advance'

// Every gesture of « Nouveau routage » refuses a closed Operation.
export async function requireOpenOperation(operationId: string, executor: typeof db | Tx = db) {
	const [operation] = await executor
		.select({ status: operations.status })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (operation.status === 'CLOSED') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'This Operation is closed' })
	}
}
