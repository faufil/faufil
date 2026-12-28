import type { NotificationFamily } from './notification-family'

// On iPhone a family is an interruption level. SOS and Urgent pass the Focus
// (Concentration); without Critical Alerts they stay quiet with the silent switch. An
// Information is shown without waking the screen.
export type IosInterruptionLevel = 'passive' | 'active' | 'time-sensitive'

const IOS_INTERRUPTION_LEVEL: Record<NotificationFamily, IosInterruptionLevel> = {
	sos: 'time-sensitive',
	urgent: 'time-sensitive',
	message: 'active',
	destination: 'active',
	information: 'passive',
}

export function iosInterruptionLevel(family: NotificationFamily): IosInterruptionLevel {
	return IOS_INTERRUPTION_LEVEL[family]
}

// The family's sound, the same file in Android's res/raw and the iPhone's app bundle
// (generate-notification-assets.mjs). An Information has none. A build without the file plays the
// system's default sound.
const FAMILY_SOUND_FILE: Record<NotificationFamily, string | null> = {
	sos: 'faufil_sos.wav',
	urgent: 'faufil_urgent.wav',
	message: 'faufil_message.wav',
	destination: 'faufil_destination.wav',
	information: null,
}

export function familySoundFile(family: NotificationFamily): string | null {
	return FAMILY_SOUND_FILE[family]
}

// The automatic move to the next point of a Tournée: one short low note, apart
// from the two notes of an arrival. Its own Android channel (« Point suivant »), so it can be cut alone.
export const NEXT_POINT_SOUND_FILE = 'faufil_next_point.wav'
