import { type LogEntry, type LogEntryFilter, matchesLogEntryFilter } from '@faufil/domain'

import { type TimedEntry, insertJournalEntry } from './journal-entries'

type JournalEntry = Omit<LogEntry, 'createdAt' | 'occurredAt'> & TimedEntry

// Whether an entry satisfies the Journal's active filter, by
// `matchesLogEntryFilter` (`@faufil/domain`), the same predicate the server's SQL
// translates. Dates travel as ISO strings (no tRPC data transformer), so they are
// rebuilt into real `Date`s first.
export function matchesJournalFilter<T extends JournalEntry>(
	entry: T,
	filter: LogEntryFilter | undefined,
): boolean {
	if (!filter) return true
	const occurredAt = entry.occurredAt ? new Date(entry.occurredAt) : null
	return matchesLogEntryFilter(
		{ ...entry, createdAt: new Date(entry.createdAt), occurredAt } satisfies LogEntry,
		filter,
	)
}

// The list on screen: the server's answer, with every entry received live
// that the active filter keeps, each at its place. An entry received while a
// request was on its way is not lost when the answer replaces the list; one the
// answer already holds is not doubled.
export function mergeLiveJournalEntries<T extends JournalEntry>(
	history: readonly T[],
	live: readonly T[],
	filter: LogEntryFilter | undefined,
): T[] {
	let merged = [...history]
	for (const entry of live) {
		if (matchesJournalFilter(entry, filter)) merged = insertJournalEntry(merged, entry)
	}
	return merged
}
