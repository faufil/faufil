// The opacity a user picked for a raster Source on this
// workstation, per user and per Operation, never sent to the server. Whether a
// Source is shown is not stored here any more: it follows the Calque tree
// (layer-tree/visibility.ts). The old `faufil-map-layers-*` key, which also held
// the checked layers, is no longer read.
const KEY_PREFIX = 'faufil-source-opacity-'

// Source id -> percent (10-100). Absent means the Source's own default.
export type SourceOpacityById = Record<string, number>

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

function buildKey(userId: string, operationId: string): string {
	return `${KEY_PREFIX}${userId}-${operationId}`
}

export function loadSourceOpacity(
	storage: ReadableStorage,
	userId: string,
	operationId: string,
): SourceOpacityById {
	const stored = storage.getItem(buildKey(userId, operationId))
	if (stored === null) return {}
	try {
		const parsed: unknown = JSON.parse(stored)
		if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
			return Object.fromEntries(
				Object.entries(parsed).filter(
					(entry): entry is [string, number] => typeof entry[1] === 'number',
				),
			)
		}
	} catch {
		// Corrupted value: nothing stored.
	}
	return {}
}

export function persistSourceOpacity(
	storage: WritableStorage,
	userId: string,
	operationId: string,
	opacity: SourceOpacityById,
): void {
	storage.setItem(buildKey(userId, operationId), JSON.stringify(opacity))
}

// Drop entries for Sources that no longer exist; same reference when nothing changed.
export function cleanSourceOpacity(
	opacity: SourceOpacityById,
	knownIds: ReadonlySet<string>,
): SourceOpacityById {
	const entries = Object.entries(opacity)
	const kept = entries.filter(([id]) => knownIds.has(id))
	return kept.length === entries.length ? opacity : Object.fromEntries(kept)
}
