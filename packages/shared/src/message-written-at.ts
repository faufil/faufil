import { db, eq, operations } from '@faufil/db'
import { resolveWrittenAt } from '@faufil/domain'

// `messages.written_at` for a send that reports how long the
// phone held it. The bound is the Operation's creation: nothing in it was written before.
export async function resolveSendWrittenAt(
	operationId: string,
	heldForMs: number | undefined,
): Promise<Date | null> {
	if (heldForMs === undefined) return null
	const [operation] = await db
		.select({ createdAt: operations.createdAt })
		.from(operations)
		.where(eq(operations.id, operationId))
	return operation ? resolveWrittenAt(new Date(), heldForMs, operation.createdAt) : null
}
