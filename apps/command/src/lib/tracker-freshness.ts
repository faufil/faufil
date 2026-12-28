// Shared between the field-supervision list and its detail page: both poll
// `instanceAdmin.listTrackerFreshness` on the exact same query key so a navigation
// from the list resolves the detail page's identity strip from react-query's cache
// instead of firing a second request — only a cold load (URL pasted into a fresh
// tab) actually pays for one.

import type { RouterOutputs } from './trpc'

export type FreshnessRow = RouterOutputs['instanceAdmin']['listTrackerFreshness'][number]

// Polling ~15s (constant, not SSE).
export const TRACKER_FRESHNESS_REFRESH_INTERVAL_MS = 15_000

// Stable identity of a Tracker (operation + asset + user) — the list's React key,
// and what the detail page matches its route params/search against.
export function trackerKey(row: Pick<FreshnessRow, 'operationId' | 'assetId' | 'userId'>): string {
	return `${row.operationId}:${row.assetId}:${row.userId ?? 'none'}`
}
