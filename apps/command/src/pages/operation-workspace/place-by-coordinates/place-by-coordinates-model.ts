import { type CoordinateFormat, type ParsedCoordinates, parseCoordinates } from '@faufil/domain'

// What « Placer par coordonnées » decides before anything is sent.

export type FormatChoice = CoordinateFormat | 'auto'

/** Every reading of the text, in the imposed format or, with « Automatique », in any. */
export function readingsOf(text: string, format: FormatChoice): ParsedCoordinates {
	return parseCoordinates(text, format === 'auto' ? undefined : format)
}

const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/

/**
 * The instant of « Relevé à », typed as a time of day. A reading is never in the future, so
 * a time later than now is yesterday's (a position heard at 23:50, typed at 00:10).
 */
export function capturedAtFromClock(clock: string, now: Date): Date | null {
	const match = CLOCK.exec(clock.trim())
	if (!match) return null
	const at = new Date(now)
	at.setHours(Number(match[1]), Number(match[2]), 0, 0)
	if (at.getTime() > now.getTime()) at.setDate(at.getDate() - 1)
	return at
}

/** Older than the Moyen's position on the map: it goes to the trail and the Journal only. */
export function isOlderThanMap(capturedAt: Date, mapCapturedAt: Date | undefined): boolean {
	return mapCapturedAt !== undefined && capturedAt.getTime() < mapCapturedAt.getTime()
}
