import { isWrittenAtShown } from '@faufil/domain'

// A Journal entry sits at the time its event happened (`occurredAt`, the
// writing of a late Message) and only falls back to its recording time.
// Same key as the server's `coalesce(occurred_at, created_at)` ordering.
export interface TimedEntry {
	id: string
	createdAt: Date | string
	occurredAt?: Date | string | null
}

export function journalEntryTime(entry: TimedEntry): Date {
	return new Date(entry.occurredAt ?? entry.createdAt)
}

// Newest first, ties broken by recording time: `logEntry.list`'s own order.
function isBefore(a: TimedEntry, b: TimedEntry): boolean {
	const byTime = journalEntryTime(b).getTime() - journalEntryTime(a).getTime()
	if (byTime !== 0) return byTime < 0
	return new Date(a.createdAt).getTime() > new Date(b.createdAt).getTime()
}

// A live entry lands at its place, not at the head: a Message written at
// 14:02 and received at 17:31 goes among the 14:02 entries. A known id is ignored.
export function insertJournalEntry<T extends TimedEntry>(entries: readonly T[], entry: T): T[] {
	if (entries.some((current) => current.id === entry.id)) return [...entries]
	const index = entries.findIndex((current) => isBefore(entry, current))
	if (index === -1) return [...entries, entry]
	return [...entries.slice(0, index), entry, ...entries.slice(index)]
}

// An export's two time cells: when it happened, then « Reçu à », the
// recording, only when the two differ by `isWrittenAtShown`'s gap.
export function journalExportTimes(entry: TimedEntry): [string, string] {
	const received = isWrittenAtShown(entry.createdAt, entry.occurredAt)
	return [
		journalEntryTime(entry).toISOString(),
		received ? new Date(entry.createdAt).toISOString() : '',
	]
}
