// The popover's "œil" per lot is the *masqué* door: local
// to this device and this account, never synced to the server (distinct from
// `importBatch.archive`, the shared/in-base door — see the router's own
// comment). Same per-device-and-account precedent as map-layer-preferences.ts
// (a shared/kiosk PC must not hand one coordinator's masked lots to the next
// login), same injected-storage testability shape.
const KEY_PREFIX = 'faufil-import-batches-hidden-'

function buildKey(userId: string, operationId: string): string {
	return `${KEY_PREFIX}${userId}-${operationId}`
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((id) => typeof id === 'string')
}

export function loadHiddenImportBatchIds(
	storage: ReadableStorage,
	userId: string,
	operationId: string,
): string[] {
	const stored = storage.getItem(buildKey(userId, operationId))
	if (stored === null) return []
	try {
		const parsed: unknown = JSON.parse(stored)
		if (isStringArray(parsed)) return parsed
	} catch {
		// Corrupted/foreign value under this key — treat as "nothing hidden".
	}
	return []
}

export function persistHiddenImportBatchIds(
	storage: WritableStorage,
	userId: string,
	operationId: string,
	hiddenIds: string[],
): void {
	storage.setItem(buildKey(userId, operationId), JSON.stringify(hiddenIds))
}

// Same "drop what the catalog no longer carries" cleanup as
// `cleanMapLayerPreferences` — a lot that's been deleted server-side must not
// leave a dangling id in local storage forever.
export function cleanHiddenImportBatchIds(
	hiddenIds: string[],
	knownBatchIds: ReadonlySet<string>,
): string[] {
	const cleaned = hiddenIds.filter((id) => knownBatchIds.has(id))
	return cleaned.length === hiddenIds.length ? hiddenIds : cleaned
}
