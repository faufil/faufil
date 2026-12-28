import AsyncStorage from '@react-native-async-storage/async-storage'

import {
	type OutboxEntry,
	migratePersistedOutboxEntries,
	recoverInterruptedSends,
} from './poi-outbox'
import { resetSentWithoutFiles } from './sent-without-files'

// The outbox's persistence. Same shape the position retry queue used before
// Retired it: load once per process lifetime behind a flag, serialise writes
// through a chain so two concurrent mutations cannot clobber each other with a stale
// snapshot.
//
// It has to survive an app close and a phone restart, which is the whole promise made to
// someone creating a point — or changing a status, or sending a message — in a dead zone:
// they can put the phone away.
//
// The storage key stays `faufil-poi-outbox` across the outbox generalisation deliberately:
// renaming it would silently drop whatever was already queued on a phone mid-upgrade.

const STORAGE_KEY = 'faufil-poi-outbox'

let entries: OutboxEntry[] = []
let loading: Promise<void> | null = null
let persistChain: Promise<void> = Promise.resolve()

function persist(): void {
	persistChain = persistChain
		.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)))
		.catch((error) => {
			console.warn('[poi-outbox] could not persist', error)
		})
}

export function flushPoiOutboxPersistence(): Promise<void> {
	return persistChain
}

// Call once at the start of a process lifetime, before any read or write.
export async function loadPersistedPoiOutbox(): Promise<OutboxEntry[]> {
	// Shared while in flight: a second caller must not write over a queue not read yet.
	loading ??= readPersisted()
	await loading
	return entries
}

async function readPersisted(): Promise<void> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		const parsed = raw ? (JSON.parse(raw) as OutboxEntry[]) : []
		// Upgrades any older `message-send` entry to the resolved-target
		// shape before anything else reads it.
		const migrated = migratePersistedOutboxEntries(Array.isArray(parsed) ? parsed : [])
		// Anything left mid-flight by a killed process is unknown, not failed — resending
		// is safe because the id was fixed before the first attempt.
		entries = recoverInterruptedSends(migrated)
		if (entries.length > 0) persist()
	} catch (error) {
		// A corrupt payload must not brick the map. Losing the queue is bad; refusing to
		// start is worse, and there is nothing to recover from unparseable JSON.
		console.warn('[poi-outbox] could not read the persisted outbox', error)
		entries = []
	}
}

export function readPoiOutbox(): OutboxEntry[] {
	return entries
}

// The single write door — every mutation goes through the pure functions in poi-outbox.ts
// and lands here, so persistence can never be forgotten at one call site.
export async function writePoiOutbox(next: OutboxEntry[]): Promise<OutboxEntry[]> {
	entries = next
	persist()
	await flushPoiOutboxPersistence()
	return entries
}

// The module-level half of `wipeLocalData`'s `resetOutbox` step
// (perform-local-wipe.ts): `clearStorageKeys` empties the persisted `faufil-poi-outbox`
// AsyncStorage entry, but this module's own `entries`/`loading` live in process memory: a
// phone that signs out and back in with a *different* account, with no restart in between,
// would otherwise answer the next `loadPersistedPoiOutbox()` with the previous account's
// queue. The same for the notes of messages sent without a file. Also the test reset.
export function resetPoiOutboxState(): void {
	entries = []
	loading = null
	persistChain = Promise.resolve()
	resetSentWithoutFiles()
}
