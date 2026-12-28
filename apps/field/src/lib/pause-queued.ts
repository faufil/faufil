import type { StatusRow } from './leave-operation'
import type { OutboxEntry } from './poi-outbox'

// Offline, the pause only exists on this phone until the queued write lands: the
// server still says the Moyen is available, so « Plus » would show nothing new. True while
// the latest status write waiting for this Operation (pending, or being sent) is the
// pause. A refused write (`failed`) no longer waits, and a status picked after the pause
// (« Disponible » in « Moi ») replaces it.
export function isPauseQueued(
	entries: ReadonlyArray<OutboxEntry>,
	statuses: ReadonlyArray<StatusRow> | undefined,
	operationId: string,
): boolean {
	const target = statuses?.find((status) => status.code === 'unavailable')
	if (!target) return false
	let latest: { statusId: string; createdAt: number } | null = null
	for (const entry of entries) {
		if (entry.kind !== 'asset-set-status' || entry.operationId !== operationId) continue
		if (entry.status === 'failed') continue
		if (!latest || entry.createdAt >= latest.createdAt) latest = entry
	}
	return latest?.statusId === target.id
}
