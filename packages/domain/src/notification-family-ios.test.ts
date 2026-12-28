import { describe, expect, it } from 'vitest'

import type { NotificationFamily } from './notification-family'
import { familySoundFile, iosInterruptionLevel } from './notification-family-ios'

// The iPhone: SOS and Urgent pass the Focus, an Information never makes a sound.
describe('the iPhone side of a family', () => {
	it.each<[NotificationFamily, string, string | null]>([
		['sos', 'time-sensitive', 'faufil_sos.wav'],
		['urgent', 'time-sensitive', 'faufil_urgent.wav'],
		['message', 'active', 'faufil_message.wav'],
		['destination', 'active', 'faufil_destination.wav'],
		['information', 'passive', null],
	])('%s: %s, %s', (family, level, sound) => {
		expect(iosInterruptionLevel(family)).toBe(level)
		expect(familySoundFile(family)).toBe(sound)
	})
})
