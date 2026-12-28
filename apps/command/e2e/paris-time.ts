// Today's midnight in Europe/Paris, the page's time zone, whatever the zone of the machine:
// the nightly runner is in UTC, where `setHours(0)` put every invented time an hour late.
export function parisMidnight(): number {
	const now = new Date()
	const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now)
	const utcMidnight = Date.parse(`${date}T00:00:00Z`)
	// Paris's offset from UTC at that instant, read back from its wall clock.
	const wall = new Date(utcMidnight).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' })
	const offset = Date.parse(`${wall.replace(' ', 'T')}Z`) - utcMidnight
	return utcMidnight - offset
}
