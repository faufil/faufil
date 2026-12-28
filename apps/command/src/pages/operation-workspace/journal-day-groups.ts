import { journalEntryTime } from './journal-entries'
import type { LogEntryRow } from './journal-entry-row'

export type JournalDayGroup = { key: string; label: string; items: LogEntryRow[] }

// Groups the (already descending) entries by calendar day: consecutive same-day entries share
// one dated header. Shared by the desktop list and the phone one.
export function groupJournalEntriesByDay(entries: LogEntryRow[], locale: string) {
	const format = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
	const out: JournalDayGroup[] = []
	for (const entry of entries) {
		const date = journalEntryTime(entry)
		const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
		const last = out[out.length - 1]
		if (last && last.key === key) last.items.push(entry)
		else out.push({ key, label: format.format(date), items: [entry] })
	}
	return out
}
