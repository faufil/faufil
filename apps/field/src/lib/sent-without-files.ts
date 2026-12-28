import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useSyncExternalStore } from 'react'

import { type MissingFileKind, refusedFileKinds } from './attachment-no-room'
import type { AttachmentLaneEntry } from './queued-attachment'

// The files a message left without because the trial had no room, by message id. Kept on
// its author's phone only: the server stores a plain text message, and everyone else reads one.
// Persisted so the bubble still says « Envoyé sans la photo » after a restart, bounded so it
// never grows without limit (the oldest notes go first).
const STORAGE_KEY = 'faufil-field-sent-without-files'
const MAX_NOTES = 200

export type SentWithoutFiles = Readonly<Record<string, readonly MissingFileKind[]>>

let notes: SentWithoutFiles = {}
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function notify(): void {
	for (const listener of listeners) listener()
}

function bounded(all: SentWithoutFiles): SentWithoutFiles {
	const ids = Object.keys(all)
	if (ids.length <= MAX_NOTES) return all
	return Object.fromEntries(ids.slice(-MAX_NOTES).map((id) => [id, all[id]]))
}

async function readPersisted(): Promise<void> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		const parsed = raw ? (JSON.parse(raw) as unknown) : {}
		const stored = parsed && typeof parsed === 'object' ? (parsed as SentWithoutFiles) : {}
		notes = bounded({ ...stored, ...notes })
		notify()
	} catch (error) {
		console.warn('[sent-without-files] could not read', error)
	}
}

export function loadSentWithoutFiles(): Promise<void> {
	loading ??= readPersisted()
	return loading
}

export function readSentWithoutFiles(): SentWithoutFiles {
	return notes
}

export async function recordSentWithoutFiles(
	messageId: string,
	kinds: readonly MissingFileKind[],
): Promise<void> {
	if (kinds.length === 0) return
	await loadSentWithoutFiles() // or the write below would drop the notes still on disk
	notes = bounded({ ...notes, [messageId]: [...kinds] })
	notify()
	try {
		await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
	} catch (error) {
		console.warn('[sent-without-files] could not persist', error)
	}
}

// Called before the confirmed message is fetched, so its bubble never shows a plain « Envoyé ».
export function recordRefusedFiles(entry: AttachmentLaneEntry): Promise<void> {
	return recordSentWithoutFiles(entry.id, refusedFileKinds(entry))
}

// The local wipe (poi-outbox-store.ts's `resetPoiOutboxState`) and the tests.
export function resetSentWithoutFiles(): void {
	notes = {}
	loading = null
	notify()
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

// What one message left behind, for its own bubble; undefined for nearly every message.
export function useMissingFiles(messageId: string): readonly MissingFileKind[] | undefined {
	useEffect(() => {
		void loadSentWithoutFiles()
	}, [])
	return useSyncExternalStore(subscribe, () => notes[messageId])
}
