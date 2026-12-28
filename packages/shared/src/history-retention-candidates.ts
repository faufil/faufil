import { and, db, eq, isNotNull, isNull, operations, organizations } from '@faufil/db'
// Which closed Operations the retention sweep would anonymize, read by
// the sweep (history-retention.ts) and by the count shown before a shorter window is saved.
import { DEFAULT_RETENTION_WINDOW_DAYS } from '@faufil/domain'

const DAY_MS = 24 * 60 * 60 * 1000

// One row per CLOSED, not-yet-anonymized Operation, its owning Organization's
// window carried along by the join — resolving it here avoids an N+1 query per
// candidate. `owningOrganizationId` can be null (the owning Organization was
// dissolved, CONTEXT.md's Operation entry) — the left join then yields a null
// `retentionWindowDays`, which resolves to the same 180-day default as an
// Organization that never customized it; there is no Organization left to hold
// a different policy. `organizationId` narrows it to one owning Organization, for
// `countOperationsPastRetention`.
interface Candidate {
	id: string
	closedAt: Date
	retentionWindowDays: number | null
}

export async function loadCandidates(organizationId?: string): Promise<Candidate[]> {
	const rows = await db
		.select({
			id: operations.id,
			closedAt: operations.closedAt,
			retentionWindowDays: organizations.retentionWindowDays,
		})
		.from(operations)
		.leftJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.where(
			and(
				eq(operations.status, 'CLOSED'),
				isNull(operations.historyAnonymizedAt),
				isNotNull(operations.closedAt),
				organizationId === undefined
					? undefined
					: eq(operations.owningOrganizationId, organizationId),
			),
		)
	// `closedAt` is non-null by the filter above, but the select type still carries
	// `Date | null`: narrow it once here rather than at every call site below.
	return rows.filter((row): row is Candidate => row.closedAt !== null)
}

// The one cutoff rule, read by the sweep and by the confirmation count.
export function isPastRetention(closedAt: Date, windowDays: number | null, now: Date): boolean {
	const days = windowDays ?? DEFAULT_RETENTION_WINDOW_DAYS
	return closedAt.getTime() + days * DAY_MS <= now.getTime()
}

// How many Operations the Organization owns that the next sweep would
// anonymize if its window were `windowDays`. Shown before a shorter window is saved.
export async function countOperationsPastRetention(
	organizationId: string,
	windowDays: number,
	now: Date = new Date(),
): Promise<number> {
	const candidates = await loadCandidates(organizationId)
	return candidates.filter((candidate) => isPastRetention(candidate.closedAt, windowDays, now))
		.length
}
