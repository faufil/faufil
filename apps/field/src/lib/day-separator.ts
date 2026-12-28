// The pure decision behind a channel's day separator pill ("Aujourd'hui" /
// "Hier" / a plain date), kept separate from any rendering so the calendar-day
// arithmetic (not the same as a 24h difference — 23:59 today and 00:01 today are the
// same day, 23:59 today and 00:01 tomorrow are not) is unit-testable without a
// component.
export type DaySeparatorLabel =
	| { kind: 'today' }
	| { kind: 'yesterday' }
	| { kind: 'date'; date: Date }

function startOfDay(date: Date): number {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function resolveDaySeparatorLabel(date: Date, now: Date): DaySeparatorLabel {
	const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / (24 * 60 * 60 * 1000))
	if (diffDays === 0) return { kind: 'today' }
	if (diffDays === 1) return { kind: 'yesterday' }
	return { kind: 'date', date }
}

// A stable key to group two timestamps on the same calendar day, independent of the
// label above (a date more than a day old has no fixed key of its own, otherwise).
export function dayKey(date: Date): string {
	return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}
