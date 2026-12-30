const mockStopPositionTracking = jest.fn().mockResolvedValue(undefined)
jest.mock('./stop-tracking', () => ({
	stopPositionTracking: (...args: unknown[]) => mockStopPositionTracking(...args),
}))

const mockWipeResidualData = jest.fn().mockResolvedValue(undefined)
jest.mock('./location', () => ({
	locationProvider: { wipeResidualData: (...args: unknown[]) => mockWipeResidualData(...args) },
}))

const mockResetOfflineMapPacks = jest.fn().mockResolvedValue(undefined)
jest.mock('./offline-map-pack-manager', () => ({
	resetOfflineMapPacks: (...args: unknown[]) => mockResetOfflineMapPacks(...args),
}))

const mockClearFieldSessionCache = jest.fn().mockResolvedValue(undefined)
jest.mock('./auth-client', () => ({
	clearFieldSessionCache: (...args: unknown[]) => mockClearFieldSessionCache(...args),
}))

const mockClearWipedStorageKeys = jest.fn().mockResolvedValue(undefined)
jest.mock('./clear-wiped-storage-keys', () => ({
	clearWipedStorageKeys: (...args: unknown[]) => mockClearWipedStorageKeys(...args),
}))

const mockResetBeaconLink = jest.fn().mockResolvedValue(undefined)
jest.mock('./meshcore/beacon-link', () => ({
	resetBeaconLink: (...args: unknown[]) => mockResetBeaconLink(...args),
}))

jest.mock('./notifications/solo-outing', () => ({
	cancelAllSoloNotifications: async () => undefined,
}))

import { performLocalWipe } from './perform-local-wipe'

beforeEach(() => {
	jest.clearAllMocks()
})

describe('performLocalWipe', () => {
	it('wires every real store into wipeLocalData', async () => {
		await performLocalWipe()

		expect(mockStopPositionTracking).toHaveBeenCalledWith('local-wipe')
		expect(mockWipeResidualData).toHaveBeenCalled()
		expect(mockResetOfflineMapPacks).toHaveBeenCalled()
		expect(mockClearFieldSessionCache).toHaveBeenCalled()
		expect(mockClearWipedStorageKeys).toHaveBeenCalled()
		expect(mockResetBeaconLink).toHaveBeenCalled()
	})

	it('completes even when a step fails, rather than leaving the wipe half-done', async () => {
		mockResetOfflineMapPacks.mockRejectedValue(new Error('native error'))
		const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

		await expect(performLocalWipe()).resolves.toBeUndefined()

		expect(mockClearFieldSessionCache).toHaveBeenCalled()
		expect(mockClearWipedStorageKeys).toHaveBeenCalled()
		warn.mockRestore()
	})
})
