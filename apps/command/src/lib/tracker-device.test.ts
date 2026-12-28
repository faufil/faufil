import { describe, expect, it } from 'vitest'

import { deviceLine } from './tracker-device'

const version = (value: string) => `Faufil ${value}`

describe('deviceLine', () => {
	it('writes model, system and app version', () => {
		expect(
			deviceLine(
				{ platform: 'android', osVersion: '16', appVersion: '1.64', deviceModel: 'Pixel 9a' },
				version,
			),
		).toBe('Pixel 9a, Android 16 · Faufil 1.64')
	})

	it('leaves out what is unknown or blank', () => {
		expect(
			deviceLine({ platform: 'ios', osVersion: ' ', appVersion: null, deviceModel: null }, version),
		).toBe('iOS')
	})

	it('is null when no phone was ever registered', () => {
		expect(deviceLine(null, version)).toBeNull()
		expect(deviceLine(undefined, version)).toBeNull()
	})
})
