// Builds the snapshot from the catalog the WMS projection check
// (wms-capabilities.ts) returned: entries it refused count as rejections, and
// previous entries it kept (service down) go back into the snapshot.

import { type Snapshot, type SnapshotBuildSummary, buildSnapshot } from './snapshot'
import type { WmsCheckResult } from './wms-capabilities'

export interface CheckedSnapshotSummary extends SnapshotBuildSummary {
	// Entries of the previous snapshot kept because their service did not answer.
	kept: number
}

export function buildCheckedSnapshot(
	checked: WmsCheckResult,
	meta: { generatedAt: string; source: string },
): { snapshot: Snapshot; summary: CheckedSnapshotSummary } {
	const built = buildSnapshot(checked.catalog, meta)
	const entries = [...checked.kept, ...built.snapshot.entries].sort((a, b) =>
		a.id.localeCompare(b.id),
	)
	const rejected = { ...built.summary.rejected }
	for (const reason of Object.values(checked.rejected)) {
		rejected[reason] = (rejected[reason] ?? 0) + 1
	}
	const read = built.summary.read + checked.kept.length + Object.keys(checked.rejected).length
	return {
		snapshot: { ...built.snapshot, entries },
		summary: { read, converted: entries.length, kept: checked.kept.length, rejected },
	}
}
