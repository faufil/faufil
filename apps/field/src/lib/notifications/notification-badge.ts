import type { NotificationFamily } from '@faufil/domain'

import { NativeModules, Platform } from 'react-native'

// The badge on the right of an Android notification (`largeIcon`), the one sure visual
// cue: Android allows no colour on buttons and some phones replace the small icon. Colours and
// icons of the approved mockup, drawn by generate-notification-assets.mjs into res/drawable-nodpi.
// Never downloaded.
export interface BadgeHint {
	// Urgent: a clock rather than a message (a missed Check-in, a lost signal, « Tout va bien ? »).
	clock?: boolean
	// Message: its author's name, for the initials. Without it, the message icon.
	authorName?: string
}

const BADGE: Record<NotificationFamily, string> = {
	sos: 'notification_badge_sos',
	urgent: 'notification_badge_urgent',
	message: 'notification_badge_message',
	destination: 'notification_badge_destination',
	information: 'notification_badge_information',
}

export const URGENT_CLOCK_BADGE = 'notification_badge_urgent_clock'

// The Message badge's colours (mockup), for the initials drawn on the phone.
const MESSAGE_BACKGROUND = '#93b4ff'
const MESSAGE_TEXT = '#12275e'

export function badgeResource(family: NotificationFamily, hint: BadgeHint = {}): string {
	return family === 'urgent' && hint.clock ? URGENT_CLOCK_BADGE : BADGE[family]
}

// "Claire Morel" → "CM", "Joël" → "J". Empty when the name has no letter.
export function initialsOf(name: string): string {
	const words = name
		.trim()
		.split(/\s+/)
		.filter((word) => /\p{L}/u.test(word))
	const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words
	return letters.map((word) => (word.match(/\p{L}/u)?.[0] ?? '').toUpperCase()).join('')
}

// What notify-kit's `largeIcon` takes. Undefined off Android: iOS shows no badge.
export async function badgeFor(
	family: NotificationFamily,
	hint: BadgeHint = {},
): Promise<string | undefined> {
	if (Platform.OS !== 'android') return undefined
	const initials = family === 'message' && hint.authorName ? initialsOf(hint.authorName) : ''
	if (!initials) return badgeResource(family, hint)
	try {
		return await NativeModules.NavisNotification.initialsBadge(
			initials,
			MESSAGE_BACKGROUND,
			MESSAGE_TEXT,
		)
	} catch {
		return badgeResource(family, hint)
	}
}
