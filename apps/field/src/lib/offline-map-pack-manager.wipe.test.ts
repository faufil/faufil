// The local wipe's offline-map-pack step. A separate file
// from a future `offline-map-pack-manager.test.ts` for the same reason the transistorsoft
// provider's suites split: this only needs `OfflineManager.resetDatabase` mocked, none of
// the download/delete/listener surface the rest of that module owns.

const mockResetDatabase = jest.fn()

jest.mock('@maplibre/maplibre-react-native', () => ({
	OfflineManager: { resetDatabase: (...args: unknown[]) => mockResetDatabase(...args) },
}))

import { resetOfflineMapPacks } from './offline-map-pack-manager'

beforeEach(() => {
	jest.clearAllMocks()
	mockResetDatabase.mockResolvedValue(undefined)
})

describe('resetOfflineMapPacks', () => {
	it('resets the native offline-pack database — a pack’s metadata carries the Operation name and extent in clear text', async () => {
		await resetOfflineMapPacks()

		expect(mockResetDatabase).toHaveBeenCalled()
	})
})
