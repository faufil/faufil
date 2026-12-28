const mockRemoveMany = jest.fn().mockResolvedValue(undefined)

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: { removeMany: (keys: Array<string>) => mockRemoveMany(keys) },
}))

import { clearWipedStorageKeys } from './clear-wiped-storage-keys'
import { SURVIVING_STORAGE_KEYS, WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'

beforeEach(() => {
	jest.clearAllMocks()
})

describe('clearWipedStorageKeys', () => {
	it('removes every key in WIPED_STORAGE_KEYS, in one call', async () => {
		await clearWipedStorageKeys()

		expect(mockRemoveMany).toHaveBeenCalledWith([...WIPED_STORAGE_KEYS])
	})

	it('never touches a surviving key', async () => {
		await clearWipedStorageKeys()

		const removed = mockRemoveMany.mock.calls[0][0] as Array<string>
		for (const survivor of SURVIVING_STORAGE_KEYS) {
			expect(removed).not.toContain(survivor)
		}
	})
})
