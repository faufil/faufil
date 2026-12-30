import { db, eq, operations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

// The capture times an Operation takes live positions for: from its opening to its closure.
// What matters is the reading's own `capturedAt`, not its arrival time, the same capture-time
// logic as the Pause intervals.
//
// - Preparing (`PREPARING`, also after a return to preparation): nothing is taken.
// - Opened (`activatedAt` set): a reading captured before the opening is not taken, so a
//   queue piled up during the preparation and sent once the Operation opens stays out.
//   `activatedAt` is stamped at the first opening only: after a reopening, readings made
//   during the second preparation by an old app can pass. Accepted, it needs no migration.
// - Closed: a reading captured after `closedAt` is not taken. A backlog captured before and
//   caught up afterwards is still genuine history. Reopening resets `closedAt`. A CLOSED row
//   with no `closedAt` (it predates the column) falls back to `updatedAt`.
// An ACTIVE or CLOSED row with no `activatedAt` (it predates the column) has no opening rule.
export interface OperationIngestWindow {
	preparing: boolean
	activatedAt: Date | null
	closedAt: Date | null
}

export async function resolveOperationIngestWindow(
	operationId: string,
): Promise<OperationIngestWindow> {
	const [operation] = await db
		.select({
			status: operations.status,
			activatedAt: operations.activatedAt,
			closedAt: operations.closedAt,
			updatedAt: operations.updatedAt,
		})
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) return { preparing: false, activatedAt: null, closedAt: null }
	return {
		preparing: operation.status === 'PREPARING',
		activatedAt: operation.activatedAt,
		closedAt: operation.status === 'CLOSED' ? (operation.closedAt ?? operation.updatedAt) : null,
	}
}

// `null` while the Operation is not CLOSED.
export async function resolveOperationClosedAt(operationId: string): Promise<Date | null> {
	return (await resolveOperationIngestWindow(operationId)).closedAt
}

export function wasCapturedAfterClosure(closedAt: Date | null, capturedAt: Date): boolean {
	return closedAt !== null && capturedAt > closedAt
}

export function wasCapturedBeforeOpening(window: OperationIngestWindow, capturedAt: Date): boolean {
	if (window.preparing) return true
	return window.activatedAt !== null && capturedAt < window.activatedAt
}

// Why a reading falls outside the window, or null when the Operation takes it.
export function outsideIngestWindow(
	window: OperationIngestWindow,
	capturedAt: Date,
): 'closed' | 'not-open' | null {
	if (wasCapturedAfterClosure(window.closedAt, capturedAt)) return 'closed'
	return wasCapturedBeforeOpening(window, capturedAt) ? 'not-open' : null
}

// Distinct from `no-active-assignment` (a BAD_REQUEST client bug) so the App
// Terrain can tell "this Operation is over" and stop tracking instead of retrying.
// Refuses only when EVERY reading is post-closure: a mixed batch keeps its backlog, and
// the backstop in `insertAndPublishPositions` drops the rest.
export function assertNotCapturedAfterClosure(closedAt: Date | null, capturedAts: Date[]): void {
	if (capturedAts.length > 0 && capturedAts.every((at) => wasCapturedAfterClosure(closedAt, at))) {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'OPERATION_CLOSED' })
	}
}
