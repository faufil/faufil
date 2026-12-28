// Imported first so its `jest.mock('@react-native-async-storage/async-storage', ...)`
// registers before anything below transitively requires the real module.
import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

import AsyncStorage from '@react-native-async-storage/async-storage'

import type { AssetSetStatusEntry } from './poi-outbox'
import {
	loadPersistedPoiOutbox,
	readPoiOutbox,
	resetPoiOutboxState,
	writePoiOutbox,
} from './poi-outbox-store'

function statusEntry(overrides: Partial<AssetSetStatusEntry> = {}): AssetSetStatusEntry {
	return {
		id: 'status-1',
		kind: 'asset-set-status',
		operationId: 'op-1',
		statusId: 'status-available',
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

beforeEach(() => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
	jest.clearAllMocks()
})

describe('poi-outbox-store', () => {
	it('loads the persisted queue only once per process lifetime', async () => {
		await writePoiOutbox([statusEntry()])

		const first = await loadPersistedPoiOutbox()
		// A second load, with nothing calling resetPoiOutboxState() in between (no app
		// restart, no wipe), must answer from the in-memory copy rather than re-reading
		// disk, the very flag that let a queue survive an account change.
		await AsyncStorage.setItem('faufil-poi-outbox', JSON.stringify([]))
		const second = await loadPersistedPoiOutbox()

		expect(first).toHaveLength(1)
		expect(second).toBe(first)
	})

	// The fix this store gained for the bug: `resetPoiOutboxState()` (called by
	// `wipeLocalData`'s `resetOutbox` step, see perform-local-wipe.ts) must actually drop
	// both the in-memory queue and the "already loaded" flag, or a fresh sign-in on the
	// same process would still answer from the previous account's cached copy.
	it('resetPoiOutboxState clears the in-memory queue and lets the next load re-read storage', async () => {
		await writePoiOutbox([statusEntry({ id: 'previous-account-entry' })])
		await loadPersistedPoiOutbox()
		expect(readPoiOutbox()).toHaveLength(1)

		// What the wipe's `clearStorageKeys` step does to the persisted copy, immediately
		// followed by the new `resetOutbox` step.
		await AsyncStorage.removeItem('faufil-poi-outbox')
		resetPoiOutboxState()

		expect(readPoiOutbox()).toEqual([])

		const reloaded = await loadPersistedPoiOutbox()
		expect(reloaded).toEqual([])
	})
})
