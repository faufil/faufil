// « Naviguer » made without network, sent later by the phone's queue, checked
// against what the Tournée became in the meantime.
import { and, asc, eq, gt, poiAssignments } from '@faufil/db'

import type { Tx } from './tour-advance'

export interface ReplayedGesture {
	// The future Dépêche's id, fixed on the phone: a resend lands on the same row.
	id: string
	// The POI the crew was going to, whatever its rank by now.
	poiId: string
	// The Dépêche the crew was leaving. Anything created after it means the Tournée moved on
	// without the phone: the server's own passage to this POI, or the PC's.
	fromDispatchId?: string
}

export const abandoned = { kind: 'abandoned' } as const

// What became of a replayed gesture before it applies: `null` = it may go on.
export async function replayOutcome(tx: Tx, assetId: string, gesture: ReplayedGesture) {
	const [same] = await tx.select().from(poiAssignments).where(eq(poiAssignments.id, gesture.id))
	if (same) return same.assetId === assetId ? ({ kind: 'existing', row: same } as const) : abandoned
	if (!gesture.fromDispatchId) return null
	// Compared in SQL: a `Date` keeps milliseconds, `created_at` microseconds.
	const from = tx
		.select({ createdAt: poiAssignments.createdAt })
		.from(poiAssignments)
		.where(and(eq(poiAssignments.id, gesture.fromDispatchId), eq(poiAssignments.assetId, assetId)))
	const [after] = await tx
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, assetId), gt(poiAssignments.createdAt, from)))
		.orderBy(asc(poiAssignments.createdAt))
		.limit(1)
	if (!after) return null
	return after.poiId === gesture.poiId ? ({ kind: 'existing', row: after } as const) : abandoned
}
