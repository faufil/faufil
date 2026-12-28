import { NativeModules } from 'react-native'

import { resolveDeviceLanguage } from './device-language'

const nativeModules = NativeModules as Record<string, unknown>
const originalI18nManager = nativeModules.I18nManager

function mockDeviceLocale(localeIdentifier: string | undefined) {
	nativeModules.I18nManager = { getConstants: () => ({ localeIdentifier }) }
}

afterEach(() => {
	nativeModules.I18nManager = originalI18nManager
})

describe('resolveDeviceLanguage', () => {
	it('resolves to the device locale when it is one Faufil ships', () => {
		mockDeviceLocale('en_US')

		expect(resolveDeviceLanguage()).toBe('en')
	})

	it('falls back to French when the device locale is not one Faufil ships', () => {
		mockDeviceLocale('de_DE')

		expect(resolveDeviceLanguage()).toBe('fr')
	})

	it('falls back to French when the device locale is unavailable', () => {
		mockDeviceLocale(undefined)

		expect(resolveDeviceLanguage()).toBe('fr')
	})

	it('falls back to French rather than throwing if reading the device locale itself throws', () => {
		nativeModules.I18nManager = {
			getConstants: () => {
				throw new Error('native module unavailable')
			},
		}

		expect(resolveDeviceLanguage()).toBe('fr')
	})
})
