// What leaves the shade on its own: an Information, an arrival and a
// withdrawn destination, after 12 h (Android's `timeoutAfter`), or when the app opens on an
// iPhone, which has no timer. A destination received waits for the arrival or the withdrawal
// that replaces it; an SOS, an Urgent and a Message wait for an answer or a reading.
import type { NotificationData } from './types'

export const NOTIFICATION_EXPIRY_MS = 12 * 60 * 60 * 1000

const EXPIRING_CODES = new Set(['POI_ASSIGNMENT_ARRIVED', 'POI_ASSIGNMENT_UNASSIGNED'])

// Reads the `data` of a notification the app posted, or of one iOS drew from a push (the
// payload's own fields: `family`, `code`).
export function expiresOnItsOwn(data: NotificationData): boolean {
	return data.family === 'information' || EXPIRING_CODES.has(String(data.code))
}
