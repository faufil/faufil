import { NEXT_POINT_SOUND_FILE, familySoundFile, iosInterruptionLevel } from '@faufil/domain'

import type { NotificationPayload } from './transport'

// `critical` (only for a device with the grant) rings through Focus
// and the silent switch. Otherwise the family's level: SOS and Urgent pass the Focus. The sound
// is the family's file in the app bundle; a build without it plays the default one.
export function apnsSound(payload: NotificationPayload): Record<string, unknown> {
	const file = payload.autoAdvance ? NEXT_POINT_SOUND_FILE : familySoundFile(payload.family)
	if (payload.renderMode === 'critical') {
		return {
			'interruption-level': 'critical',
			sound: { critical: 1, name: file ?? 'default', volume: 1.0 },
		}
	}
	return {
		'interruption-level': iosInterruptionLevel(payload.family),
		...(file ? { sound: file } : {}),
	}
}
