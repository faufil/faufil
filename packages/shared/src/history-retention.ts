// The automatic anonymization sweep: once a CLOSED Operation's
// owning Organization retention window has elapsed since `closedAt`, this strips
// User identifiers from its History (positions/assignments) and its Journal
// `system` entries, exactly the "identifiants personnels retirés,
// rôle/équipe/position conservés" rule already established by the account
// deletion mechanism for the same columns — reused here, not reinvented:
//
//   - positions.userId / assignments.userId — already nullable + `SET NULL`,
//     an anonymized row keeps its track and loses only the person.
//   - logEntries.authorId — already nullable + `SET NULL` for `kind='system'` only;
//     `manual` entries are untouched (their `authorLabel`
//     snapshot is what keeps their author nominative indefinitely).
//
// This module only adds the *trigger*: a per-Operation window (owning
// Organization's `retentionWindowDays`, default 180) instead of a per-User
// account-deletion event. Scheduling is external, same shape as
// `device-debug-log-retention.ts` — there is no in-process scheduler in apps/api
// today; see `apps/api/scripts/sweep-operation-history-retention.ts`.
import { and, assignments, db, eq, isNotNull, logEntries, operations, positions } from '@faufil/db'

import { DEFAULT_RETENTION_WINDOW_DAYS } from '@faufil/domain'

import { isPastRetention, loadCandidates } from './history-retention-candidates'
import { type CatchUps, catchUpAnonymized, withPeopleRemoved } from './history-retention-people'
import { renameOperationTemporaryAssets } from './history-retention-temporary-assets'
import { removeOperationAttachments } from './routers/message-attachment-removal'

export { DEFAULT_RETENTION_WINDOW_DAYS }

// The decision's own phrasing, reused verbatim for this policy's audit
// description ("défaut (180j)" reads as "not customized", not as "null").
export function describeRetentionWindow(days: number | null): string {
	if (days === null) return `défaut (${DEFAULT_RETENTION_WINDOW_DAYS}j)`
	return `${days}j`
}

export interface SweepOperationHistoryRetentionResult extends CatchUps {
	scanned: number
	anonymized: number
}

// The anonymization body itself, scoped to one Operation and run inside the caller's
// transaction: every write plus the `historyAnonymizedAt` stamp commit or roll back
// together, so an interruption never leaves an Operation half-anonymized. The
// `isNotNull` guards keep each `UPDATE` off rows it has nothing to do.
async function anonymizeOperationHistory(
	tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
	operationId: string,
	stampedAt: Date,
): Promise<void> {
	await tx
		.update(positions)
		.set({ userId: null })
		.where(and(eq(positions.operationId, operationId), isNotNull(positions.userId)))
	await tx
		.update(assignments)
		.set({ userId: null })
		.where(and(eq(assignments.operationId, operationId), isNotNull(assignments.userId)))
	await tx
		.update(logEntries)
		.set({ authorId: null })
		.where(
			and(
				eq(logEntries.operationId, operationId),
				eq(logEntries.kind, 'system'),
				isNotNull(logEntries.authorId),
			),
		)
	await renameOperationTemporaryAssets(tx, operationId)
	// The Message files go with the History; the disk follows within the hour.
	await removeOperationAttachments(tx, operationId, stampedAt)
	await tx
		.update(operations)
		.set({ historyAnonymizedAt: stampedAt })
		.where(eq(operations.id, operationId))
}

// The sweep, run once per invocation (daily, via the CronJob). `now` is injectable
// for tests. Idempotent: only Operations with `historyAnonymizedAt IS NULL` are
// candidates. One transaction per Operation (the issue's requirement): an interruption
// rolls back only the one in flight, which is a candidate again on the next run.
export async function sweepExpiredOperationHistory(
	now: Date = new Date(),
): Promise<SweepOperationHistoryRetentionResult> {
	const candidates = await loadCandidates()
	let anonymized = 0
	for (const candidate of candidates) {
		if (!isPastRetention(candidate.closedAt, candidate.retentionWindowDays, now)) continue
		await db.transaction((tx) =>
			withPeopleRemoved(tx, candidate.id, () => anonymizeOperationHistory(tx, candidate.id, now)),
		)
		anonymized++
	}
	return { scanned: candidates.length, anonymized, ...(await catchUpAnonymized()) }
}
