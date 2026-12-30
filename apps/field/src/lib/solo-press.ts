import { SOLO_CHECK_IN_ACTION_ID } from './notifications/solo-outing'
import type { NotificationData } from './notifications/types'
import { keepSoloAnswer } from './solo-answer'

// One press of « Tout va bien » can reach the app twice: the background handler gets it,
// and the screen the press opens reads it again as its launch notification. Both carry the
// `pressKey` the trigger was scheduled with (its id and its instant), and the second one is
// dropped here. Two different notifications never share a key, so no real press is lost,
// however short the interval or the time left before the planned end. A trigger scheduled
// before the key existed has none, and its press is always taken.
const SEEN_KEPT = 16
const seen: string[] = []

export function isNewSoloPress(data: NotificationData | undefined): data is NotificationData {
	if (data?.action !== SOLO_CHECK_IN_ACTION_ID) return false
	const key = data.pressKey
	if (typeof key !== 'string') return true
	if (seen.includes(key)) return false
	seen.push(key)
	if (seen.length > SEEN_KEPT) seen.shift()
	return true
}

export function resetSoloPress(): void {
	seen.length = 0
}

// The background handler: keeps the press unless the screen it opened already took it. A
// press `keepSoloAnswer` would ignore is not marked as seen.
export async function keepSoloPress(data: NotificationData | undefined): Promise<void> {
	if (typeof data?.soloOutingId !== 'string') return
	if (isNewSoloPress(data)) await keepSoloAnswer(data)
}
