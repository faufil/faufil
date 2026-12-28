import { NativeModules, Platform } from 'react-native'
import { getDeviceInfo } from './device-info'

// Like app-version.ts, getDeviceInfo reads the RNDeviceInfo native module off the
// registry directly rather than importing react-native-device-info (whose module-init
// throw Metro turns into an *uncatchable* fatal error under Bridgeless). So the
// absent-module and throwing-getter cases must degrade every field to null and never
// throw — opening the feedback form must stay safe. We assert only the
// external behaviour (captured values + degradation), not the internal read mechanics.
const nativeModules = NativeModules as Record<string, unknown>
const platform = Platform as { OS: string }
const originalOS = platform.OS

describe('getDeviceInfo', () => {
	afterEach(() => {
		nativeModules.RNDeviceInfo = undefined
		platform.OS = originalOS
	})

	it('resolves platform from Platform.OS even when the native module is absent', async () => {
		nativeModules.RNDeviceInfo = undefined
		platform.OS = 'android'
		const info = await getDeviceInfo()
		expect(info).toEqual({
			platform: 'android',
			osVersion: null,
			deviceModel: null,
			deviceId: null,
		})
	})

	it('maps Platform.OS === ios to the ios feedback platform (first-class iOS tester)', async () => {
		platform.OS = 'ios'
		const info = await getDeviceInfo()
		expect(info.platform).toBe('ios')
	})

	it('reads a clean osVersion + readable model from getConstants(), and the async uniqueId', async () => {
		platform.OS = 'android'
		nativeModules.RNDeviceInfo = {
			getConstants: () => ({ systemVersion: '14', model: 'Pixel 9a' }),
			getUniqueId: async () => 'android-id-abc',
		}
		const info = await getDeviceInfo()
		expect(info).toEqual({
			platform: 'android',
			osVersion: '14',
			deviceModel: 'Pixel 9a',
			deviceId: 'android-id-abc',
		})
	})

	it('reads constants exposed as direct properties on an older bridge', async () => {
		platform.OS = 'ios'
		nativeModules.RNDeviceInfo = {
			systemVersion: '17.5',
			model: 'iPhone 15',
			uniqueId: 'idfv-xyz',
		}
		const info = await getDeviceInfo()
		expect(info.osVersion).toBe('17.5')
		expect(info.deviceModel).toBe('iPhone 15')
		expect(info.deviceId).toBe('idfv-xyz')
	})

	it('falls back to a uniqueId constant when getUniqueId resolves nullish', async () => {
		nativeModules.RNDeviceInfo = {
			getConstants: () => ({ systemVersion: '13', model: 'SM-G991B', uniqueId: 'fallback-id' }),
			getUniqueId: async () => undefined as unknown as string,
		}
		const info = await getDeviceInfo()
		expect(info.deviceId).toBe('fallback-id')
	})

	it('degrades each field to null (never throws) when a getter throws — platform still set', async () => {
		platform.OS = 'android'
		nativeModules.RNDeviceInfo = {
			getConstants: () => {
				throw new Error('NativeModule.RNDeviceInfo is null')
			},
		}
		const info = await getDeviceInfo()
		expect(info).toEqual({
			platform: 'android',
			osVersion: null,
			deviceModel: null,
			deviceId: null,
		})
	})

	it('degrades deviceId to null when the async getUniqueId rejects, keeping the sync fields', async () => {
		platform.OS = 'android'
		nativeModules.RNDeviceInfo = {
			getConstants: () => ({ systemVersion: '14', model: 'Pixel 9a' }),
			getUniqueId: async () => {
				throw new Error('unique id unavailable')
			},
		}
		const info = await getDeviceInfo()
		// The throw aborts before osVersion/model are assigned? No — they are read before
		// getUniqueId, so they survive; only deviceId stays null.
		expect(info.osVersion).toBe('14')
		expect(info.deviceModel).toBe('Pixel 9a')
		expect(info.deviceId).toBeNull()
	})
})
