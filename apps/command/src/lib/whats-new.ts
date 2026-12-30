import type { CommandReleaseNote } from '@faufil/i18n'

// The latest App Coordination note shows once per browser: what is remembered is its week,
// so lines added later the same week wait for the next one.
const STORAGE_KEY = 'faufil-whats-new-seen-week'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

/** Weeks are ISO dates (`YYYY-MM-DD`), so they compare as strings. */
export function hasUnseenWhatsNew(
	notes: readonly CommandReleaseNote[],
	seenWeek: string | null,
	accountCreatedAt: Date,
): boolean {
	const latest = notes[0]
	if (!latest) return false
	if (seenWeek !== null && seenWeek >= latest.week) return false
	// An account opened after that week never knew the app without these changes.
	const weekEnd = Date.parse(`${latest.week}T00:00:00Z`) + WEEK_MS
	return accountCreatedAt.getTime() < weekEnd
}

// Private browsing or blocked site data throws: nothing seen, nothing remembered.
export function readSeenWhatsNewWeek(storage: ReadableStorage): string | null {
	try {
		return storage.getItem(STORAGE_KEY)
	} catch {
		return null
	}
}

export function markWhatsNewSeen(storage: WritableStorage, week: string): void {
	try {
		storage.setItem(STORAGE_KEY, week)
	} catch {
		// The card comes back on the next load; nothing else breaks.
	}
}
