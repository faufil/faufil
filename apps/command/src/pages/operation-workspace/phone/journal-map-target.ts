import type { LogEntryRow } from '../journal-entry-row'

export type JournalMapTarget = { kind: 'asset' | 'poi' | 'zone'; id: string }

export interface OnMapIds {
	/** Moyens with a current position: the map can center on them. */
	assetIds: ReadonlySet<string>
	poiIds: ReadonlySet<string>
	zoneIds: ReadonlySet<string>
}

// What « Voir sur la carte » shows for a Journal entry: its Moyen, POI or Zone, only when
// the map still has it. The target carries no foreign key: it may be gone.
export function journalMapTarget(
	entry: Pick<LogEntryRow, 'targetType' | 'targetId'>,
	onMap: OnMapIds,
): JournalMapTarget | null {
	const { targetType, targetId } = entry
	if (!targetId) return null
	if (targetType === 'asset' && onMap.assetIds.has(targetId)) return { kind: 'asset', id: targetId }
	if (targetType === 'poi' && onMap.poiIds.has(targetId)) return { kind: 'poi', id: targetId }
	if (targetType === 'zone' && onMap.zoneIds.has(targetId)) return { kind: 'zone', id: targetId }
	return null
}
