// The one way server-written Journal text spells a time or a day. Always
// in Paris time, like the Organization-creation invitation e-mail
// (`provisioning-invite-email.ts`), never the server's own zone nor UTC: an
// instance outside that zone reads Paris time in these texts (no per-instance
// zone yet). Entries already written are never rewritten.
const JOURNAL_TIME_ZONE = 'Europe/Paris'

const dayFormat = new Intl.DateTimeFormat('fr-FR', {
	timeZone: JOURNAL_TIME_ZONE,
	day: '2-digit',
	month: '2-digit',
	year: 'numeric',
})

const hourFormat = new Intl.DateTimeFormat('fr-FR', {
	timeZone: JOURNAL_TIME_ZONE,
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23',
})

// « 22/12/2026 », the Paris day of `at`.
export function formatJournalDate(at: Date): string {
	return dayFormat.format(at)
}

// « 19:18 » when `at` falls on the same Paris day as the entry being written
// (`writtenAt`), « 23/12/2026 à 02:18 » otherwise.
export function formatJournalTime(at: Date, writtenAt: Date = new Date()): string {
	const time = hourFormat.format(at)
	const day = formatJournalDate(at)
	return day === formatJournalDate(writtenAt) ? time : `${day} à ${time}`
}

// « Période : 22/12/2026 → 23/12/2026. » for a Journal filter, `null` without a bound.
export function formatJournalPeriod(filter: { from?: Date; to?: Date } | undefined): string | null {
	if (!filter?.from && !filter?.to) return null
	const from = filter.from ? formatJournalDate(filter.from) : '…'
	const to = filter.to ? formatJournalDate(filter.to) : '…'
	return `Période : ${from} → ${to}.`
}
