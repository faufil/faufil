import AsyncStorage from '@react-native-async-storage/async-storage'

import { readConnectivity } from './connectivity'
import { type SentRecord, appendSent, internetChannel } from './sends'

// What the server confirmed over the last 24 h, for « Envois » and the pill's « Reçu ».
// Kept apart from the outbox, which forgets an entry once it lands. Written by
// a send that the server answered (`sendOutboxEntry`, the POI fast path), never before.
const SENT_LOG_STORAGE_KEY = 'faufil-field-sent-log'

let log: SentRecord[] = []
let loaded: Promise<void> | null = null
// Bumped by the local wipe: a record or a load started before it must not write the
// previous account's sends back.
let generation = 0
const listeners = new Set<() => void>()

function notify(): void {
	for (const listener of listeners) listener()
}

async function publish(next: SentRecord[], startedIn: number): Promise<void> {
	if (startedIn !== generation) return
	log = next
	notify()
	await AsyncStorage.setItem(SENT_LOG_STORAGE_KEY, JSON.stringify(next)).catch(() => undefined)
	// The wipe ran while the write was in flight: take back what it just put down.
	if (startedIn !== generation)
		await AsyncStorage.removeItem(SENT_LOG_STORAGE_KEY).catch(() => undefined)
}

// The in-memory half of the local wipe; the stored copy goes with the wiped keys.
export function resetSentLogState(): void {
	generation += 1
	log = []
	loaded = null
	notify()
}

export function loadSentLog(): Promise<void> {
	const startedIn = generation
	loaded ??= AsyncStorage.getItem(SENT_LOG_STORAGE_KEY)
		.then((raw) => {
			const stored = raw ? (JSON.parse(raw) as SentRecord[]) : []
			if (Array.isArray(stored) && startedIn === generation) {
				log = stored.reduceRight((kept, record) => appendSent(kept, record, Date.now()), log)
				notify()
			}
		})
		.catch(() => undefined)
	return loaded
}

export async function recordDelivered(
	entry: Pick<SentRecord, 'id' | 'operationId' | 'kind' | 'text'>,
): Promise<void> {
	const startedIn = generation
	const at = Date.now()
	const channel = internetChannel(await readConnectivity())
	const { id, operationId, kind, text } = entry
	await publish(appendSent(log, { id, operationId, kind, text, channel, at }, at), startedIn)
}

export function readSentLog(): SentRecord[] {
	return log
}

export function subscribeSentLog(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}
