import type { FreshnessTier } from './filter-trackers'
import type { FreshnessRow } from './tracker-freshness'

type GroupedRow = Pick<
	FreshnessRow,
	| 'operationId'
	| 'operationName'
	| 'organizationId'
	| 'organizationName'
	| 'organizationTag'
	| 'organizationLogoUrl'
	| 'tier'
>

export type TrackerGroup<Row extends GroupedRow> = {
	operationId: string
	operationName: string
	organization: { id: string; name: string; tag: string; logoUrl: string | null }
	silent: number
	rows: Row[]
}

const TIER_ORDER: Record<FreshnessTier, number> = { silent: 0, warning: 1, fresh: 2 }

// « Trackers en service » one group per Operation (mockup admin-08): the Operations with the
// most Trackers without a position first, then by name. Two Operations can share a name, so a
// group is keyed on the id. In a group: without a position, late, then up to date, keeping the
// server order inside a state (oldest reception first).
export function groupTrackersByOperation<Row extends GroupedRow>(
	rows: readonly Row[],
): TrackerGroup<Row>[] {
	const groups = new Map<string, TrackerGroup<Row>>()
	for (const row of rows) {
		let group = groups.get(row.operationId)
		if (!group) {
			group = {
				operationId: row.operationId,
				operationName: row.operationName,
				organization: {
					id: row.organizationId,
					name: row.organizationName,
					tag: row.organizationTag,
					logoUrl: row.organizationLogoUrl,
				},
				silent: 0,
				rows: [],
			}
			groups.set(row.operationId, group)
		}
		group.rows.push(row)
		if (row.tier === 'silent') group.silent += 1
	}
	for (const group of groups.values())
		group.rows.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier])
	return [...groups.values()].sort(
		(a, b) =>
			b.silent - a.silent ||
			a.operationName.localeCompare(b.operationName, 'fr') ||
			a.operationId.localeCompare(b.operationId),
	)
}

// The search of the Terrain page: a part of the name or of the e-mail, without case. It runs
// before the other filters, so the État chips count what it leaves.
export function matchesTrackerSearch(
	row: Pick<FreshnessRow, 'trackerName' | 'trackerEmail'>,
	query: string,
): boolean {
	const q = query.trim().toLocaleLowerCase()
	if (!q) return true
	return [row.trackerName, row.trackerEmail].some((field) => field?.toLocaleLowerCase().includes(q))
}
