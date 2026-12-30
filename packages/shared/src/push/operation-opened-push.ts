// « Opération ouverte »: a phone in a pocket does not read the Operation's status, so the
// opening is pushed to everyone assigned to a Moyen at that moment. The author too: they
// often open from a computer, and their phone has to start tracking.
import { and, assignments, db, eq, isNull, ne, operationMembers } from '@faufil/db'
import { OPERATION_OPENED_CODE, isOperationOpening } from '@faufil/domain'

import type { DispatchLogEntry } from './resolve-recipients'
import type { NotificationPayload } from './transport'

// Every person with a live Assignment in the Operation, Observers aside. Nothing for the
// other status changes: closing or going back to preparation notifies nobody.
export async function resolveOperationOpenedCrew(entry: DispatchLogEntry): Promise<string[]> {
	if (!isOperationOpening(entry)) return []
	const rows = await db
		.select({ userId: assignments.userId })
		.from(assignments)
		.innerJoin(
			operationMembers,
			and(
				eq(operationMembers.operationId, assignments.operationId),
				eq(operationMembers.userId, assignments.userId),
			),
		)
		.where(
			and(
				eq(assignments.operationId, entry.operationId),
				isNull(assignments.endedAt),
				ne(operationMembers.role, 'OBSERVER'),
			),
		)
	return rows.map((row) => row.userId).filter((userId): userId is string => userId !== null)
}

// One notification per Operation on the phone: a later opening replaces the earlier one.
export function operationOpenedDisplayKey(operationId: string): string {
	return `operation-opened:${operationId}`
}

// The entry's payload under its own code. Its `logEntryId` stays the entry's.
export function operationOpenedPayload(payload: NotificationPayload): NotificationPayload {
	return {
		...payload,
		code: OPERATION_OPENED_CODE,
		target: 'Me',
		displayKey: operationOpenedDisplayKey(payload.operationId),
	}
}
