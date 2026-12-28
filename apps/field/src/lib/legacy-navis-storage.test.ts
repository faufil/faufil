const mockGetAllKeys = jest.fn()
const mockRemoveMany = jest.fn().mockResolvedValue(undefined)
const mockResetGenericPassword = jest.fn().mockResolvedValue(true)

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getAllKeys: () => mockGetAllKeys(),
		removeMany: (keys: Array<string>) => mockRemoveMany(keys),
	},
}))
jest.mock('react-native-keychain', () => ({
	resetGenericPassword: (options: unknown) => mockResetGenericPassword(options),
}))

import { clearLegacyNavisStorage } from './legacy-navis-storage'
import { SURVIVING_STORAGE_KEYS, WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'

beforeEach(() => {
	jest.clearAllMocks()
	mockGetAllKeys.mockResolvedValue([])
})

describe('clearLegacyNavisStorage', () => {
	it('erases the old Navis session from the keychain', async () => {
		await clearLegacyNavisStorage()

		expect(mockResetGenericPassword).toHaveBeenCalledWith({ service: 'navis-field-session' })
	})

	it('erases every old navis-* and navis.* key, and nothing else', async () => {
		mockGetAllKeys.mockResolvedValue([
			'navis-field-server-profile',
			'navis-field-language',
			'navis-poi-outbox',
			'navis.diagnosticLog.uploadWatermark',
			'faufil-field-server-profile',
			'faufil-poi-outbox',
			'something-else',
		])

		await clearLegacyNavisStorage()

		expect(mockRemoveMany).toHaveBeenCalledWith([
			'navis-field-server-profile',
			'navis-field-language',
			'navis-poi-outbox',
			'navis.diagnosticLog.uploadWatermark',
		])
	})

	it('makes no storage write when no old key is left', async () => {
		mockGetAllKeys.mockResolvedValue(['faufil-field-language'])

		await clearLegacyNavisStorage()

		expect(mockRemoveMany).not.toHaveBeenCalled()
	})

	it('still erases the keychain session when the storage read fails', async () => {
		mockGetAllKeys.mockRejectedValue(new Error('AsyncStorage unavailable'))

		await expect(clearLegacyNavisStorage()).rejects.toThrow('AsyncStorage unavailable')
		expect(mockResetGenericPassword).toHaveBeenCalledWith({ service: 'navis-field-session' })
	})

	// Nothing is carried over: every key the app uses now carries the new prefix, so the
	// cleanup can never erase a current value.
	it('no current key starts with an old prefix', () => {
		for (const key of [...WIPED_STORAGE_KEYS, ...SURVIVING_STORAGE_KEYS]) {
			expect(key).toMatch(/^faufil[-.]/)
		}
	})
})
