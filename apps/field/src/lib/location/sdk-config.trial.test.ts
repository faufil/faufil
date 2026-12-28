jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		LogLevel: { Verbose: 5, Off: 0 },
		DesiredAccuracy: { High: -1 },
		LocationFilterPolicy: { Conservative: 2 },
		logger: { ORDER_DESC: -1 },
	},
}))

import { Platform } from 'react-native'

import { type SdkRuntimeState, buildSdkConfig } from './sdk-config'

// A trial Operation shows iOS's location mark in the status bar, nothing else changes.
describe('repère de localisation à l’essai', () => {
	const base: SdkRuntimeState = {
		url: null,
		token: null,
		operationId: 'op-1',
		paused: false,
		soloAwake: false,
		trialIndicator: false,
	}
	const originalOS = Platform.OS
	afterEach(() => {
		Platform.OS = originalOS
	})

	it('iOS, à l’essai : le repère est actif', () => {
		Platform.OS = 'ios'
		expect(buildSdkConfig({ ...base, trialIndicator: true }).geolocation).toMatchObject({
			showsBackgroundLocationIndicator: true,
		})
	})

	it('iOS, hors essai : la config est celle d’avant', () => {
		Platform.OS = 'ios'
		expect(buildSdkConfig(base).geolocation).not.toHaveProperty('showsBackgroundLocationIndicator')
	})

	it('Android, à l’essai : la config ne change pas', () => {
		Platform.OS = 'android'
		expect(buildSdkConfig({ ...base, trialIndicator: true })).toEqual(buildSdkConfig(base))
	})
})
