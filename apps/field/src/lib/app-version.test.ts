import { NativeModules } from 'react-native'
import { getAppVersionValue } from './app-version'

// Recurrence — the real-world failure is that the RNDeviceInfo native
// module is simply absent (autolinking dropped it, or a stale native build), so
// NativeModules.RNDeviceInfo is null. getAppVersionValue reads that registry
// directly rather than importing react-native-device-info (whose module-init
// throw Metro turns into an *uncatchable* fatal error under Bridgeless), so the
// absent-module case must degrade to '—', never throw.
const nativeModules = NativeModules as Record<string, unknown>

describe('getAppVersionValue', () => {
	afterEach(() => {
		nativeModules.RNDeviceInfo = undefined
	})

	it("returns '—' when the native RNDeviceInfo module is absent", () => {
		nativeModules.RNDeviceInfo = undefined
		expect(getAppVersionValue()).toBe('—')
	})

	it('reads appVersion/buildNumber from getConstants()', () => {
		nativeModules.RNDeviceInfo = {
			getConstants: () => ({ appVersion: '1.2.3', buildNumber: '42' }),
		}
		expect(getAppVersionValue()).toBe('1.2.3 (42)')
	})

	it('reads appVersion/buildNumber exposed as direct constants (older bridge)', () => {
		nativeModules.RNDeviceInfo = { appVersion: '9.9.9', buildNumber: '100' }
		expect(getAppVersionValue()).toBe('9.9.9 (100)')
	})

	it("returns '—' instead of throwing when reading the module throws", () => {
		nativeModules.RNDeviceInfo = {
			getConstants: () => {
				throw new Error('NativeModule.RNDeviceInfo is null')
			},
		}
		expect(getAppVersionValue()).toBe('—')
	})
})
