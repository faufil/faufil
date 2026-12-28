// A minimal in-memory AsyncStorage double, shared by every test that needs a real
// AsyncStorage-backed module (poi-outbox-store.ts today) to actually run under Jest —
// importing @react-native-async-storage/async-storage at all throws without a mock,
// same trap NetInfo and RNDeviceInfo document elsewhere in this app. Import this module
// for its `jest.mock` side effect before importing anything that transitively reaches
// AsyncStorage; call `clearMockAsyncStorage()` in `beforeEach`.
let mockAsyncStorageContents: Record<string, string> = {}

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: jest.fn(
			(key: string): Promise<string | null> =>
				Promise.resolve(mockAsyncStorageContents[key] ?? null),
		),
		setItem: jest.fn((key: string, value: string): Promise<void> => {
			mockAsyncStorageContents[key] = value
			return Promise.resolve()
		}),
		removeItem: jest.fn((key: string): Promise<void> => {
			delete mockAsyncStorageContents[key]
			return Promise.resolve()
		}),
	},
}))

export function clearMockAsyncStorage(): void {
	mockAsyncStorageContents = {}
}
