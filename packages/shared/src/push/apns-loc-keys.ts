// The iOS loc-keys of a push. The OS draws a killed-app alert from the app's own
// Localizable.strings; a key the installed build does not have shows raw on the phone.
import { notificationTextStem } from '@faufil/domain'

import type { NotificationPayload } from './transport'

type StemSource = Pick<NotificationPayload, 'code' | 'level' | 'alertCause' | 'autoAdvance'>

// The stem for the newest build: the same rule as the phone's own text (notification-text.ts).
export function locKeyStemOf(payload: StemSource): string {
	return notificationTextStem(payload)
}

// The server ships before the app. A stem added after the first App Terrain release
// names the release that first has its strings, and the text an older build shows instead.
const STEM_SINCE: Record<string, { since: [number, number, number]; older: string }> = {
	urgentMessage: { since: [1, 64, 0], older: 'message' },
	sosLifted: { since: [1, 64, 0], older: 'generic' },
	// The withdrawal, the end of an Alerte and the passage to the next point.
	unassigned: { since: [1, 65, 0], older: 'dispatch' },
	sosAcknowledged: { since: [1, 65, 0], older: 'generic' },
	sosClosed: { since: [1, 65, 0], older: 'generic' },
	alertAcknowledged: { since: [1, 65, 0], older: 'generic' },
	alertClosed: { since: [1, 65, 0], older: 'generic' },
	nextPoint: { since: [1, 65, 0], older: 'dispatch' },
	operationOpened: { since: [1, 67, 0], older: 'generic' },
}

// `1.63.0 (1934)` → [1, 63, 0]. Anything else is an unknown build.
function parseAppVersion(appVersion: string | null): [number, number, number] | null {
	const match = appVersion?.match(/^(\d+)\.(\d+)\.(\d+)/)
	return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null
}

function isAtLeast(version: [number, number, number], since: [number, number, number]) {
	for (let i = 0; i < 3; i++) {
		if (version[i] !== since[i]) return version[i] > since[i]
	}
	return true
}

// The stem for one device. An unknown build is treated as an old one: the older text is
// less precise, a raw key is unreadable.
export function locKeyStemFor(payload: StemSource, appVersion: string | null): string {
	const stem = locKeyStemOf(payload)
	const added = STEM_SINCE[stem]
	if (!added) return stem
	const version = parseAppVersion(appVersion)
	return version && isAtLeast(version, added.since) ? stem : added.older
}
