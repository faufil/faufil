import AsyncStorage from '@react-native-async-storage/async-storage'

import { type StoredReceivedRecord, purgeExpiredRecords } from './received-records'

// The received records, kept across an app close. Same shape as sent-log-store.ts: loaded
// once, written through one door, and a generation the local wipe bumps so a write started
// before it cannot put the previous account's records back.
export const RECEIVED_RECORDS_STORAGE_KEY = 'faufil-field-received-records'

interface StoredFile {
	version: 1
	records: StoredReceivedRecord[]
}

let records: StoredReceivedRecord[] = []
let loaded: Promise<void> | null = null
let generation = 0
let chain: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function notify(): void {
	for (const listener of listeners) listener()
}

function parse(raw: string | null): StoredReceivedRecord[] {
	if (!raw) return []
	const file = JSON.parse(raw) as Partial<StoredFile>
	return Array.isArray(file.records) ? file.records : []
}

export function loadReceivedRecords(): Promise<StoredReceivedRecord[]> {
	const startedIn = generation
	loaded ??= AsyncStorage.getItem(RECEIVED_RECORDS_STORAGE_KEY)
		.then((raw) => {
			if (startedIn !== generation) return
			records = purgeExpiredRecords([...parse(raw), ...records], Date.now())
			notify()
		})
		// Unreadable: start empty rather than keep the map from opening. Never logs the content.
		.catch(() => console.warn('[received-records] could not read the kept records'))
	return loaded.then(() => records)
}

export function readReceivedRecordsStore(): StoredReceivedRecord[] {
	return records
}

/** Runs `change` on the loaded records, one change at a time, and persists the result. */
export function updateReceivedRecords<T>(
	change: (current: StoredReceivedRecord[]) => { records: StoredReceivedRecord[]; result: T },
): Promise<T> {
	const startedIn = generation
	const run = chain.then(async () => {
		await loadReceivedRecords()
		const { records: next, result } = change(purgeExpiredRecords(records, Date.now()))
		if (startedIn !== generation) return result
		records = next
		notify()
		const file: StoredFile = { version: 1, records: next }
		await AsyncStorage.setItem(RECEIVED_RECORDS_STORAGE_KEY, JSON.stringify(file)).catch(() =>
			console.warn('[received-records] could not keep the records'),
		)
		if (startedIn !== generation) await AsyncStorage.removeItem(RECEIVED_RECORDS_STORAGE_KEY)
		return result
	})
	chain = run.then(
		() => undefined,
		() => undefined,
	)
	return run
}

export function subscribeReceivedRecords(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

// The in-memory half of the local wipe; the stored copy goes with the wiped keys.
export function resetReceivedRecordsState(): void {
	generation += 1
	records = []
	loaded = null
	chain = Promise.resolve()
	notify()
}
