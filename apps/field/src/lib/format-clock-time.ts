// Absolute wall-clock time ("Dernier envoi" while paused, next Check-in): a
// relative "il y a X" would keep ticking against a frozen mark. It follows the
// app language (never the device locale), like the message times: 24 hours in
// French, AM/PM in English. By hand rather than `Intl`, whose output varies with ICU.
export function formatClockTime(at: Date, language: string): string {
	const hours = at.getHours()
	const mm = String(at.getMinutes()).padStart(2, '0')
	if (!language.toLowerCase().startsWith('en')) return `${String(hours).padStart(2, '0')}:${mm}`
	return `${hours % 12 === 0 ? 12 : hours % 12}:${mm} ${hours < 12 ? 'AM' : 'PM'}`
}
