import type { FreshnessRow } from './tracker-freshness'

export type FreshnessTier = FreshnessRow['tier']
// The État chips' order (mockup admin-08), also the address's `tier` values.
export const TRACKER_TIERS = [
	'silent',
	'warning',
	'fresh',
] as const satisfies readonly FreshnessTier[]

// (mockup admin-08) — the Terrain list's Organisation, Opération and État filters.
// The État chips count what the Organisation and Opération filters leave, so each says
// how many rows it would show. The server order (silent first) is kept.
export function filterTrackers<
	Row extends Pick<FreshnessRow, 'organizationId' | 'operationId' | 'tier'>,
>(
	rows: readonly Row[],
	filter: { organizationId?: string; operationId?: string; tier?: FreshnessTier },
) {
	const scoped = rows.filter(
		(row) =>
			(!filter.organizationId || row.organizationId === filter.organizationId) &&
			(!filter.operationId || row.operationId === filter.operationId),
	)
	const counts: Record<FreshnessTier, number> = { silent: 0, warning: 0, fresh: 0 }
	for (const row of scoped) counts[row.tier] += 1
	return {
		rows: filter.tier ? scoped.filter((row) => row.tier === filter.tier) : scoped,
		total: scoped.length,
		counts,
	}
}
