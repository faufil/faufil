// Imported first so its `jest.mock('@react-native-async-storage/async-storage', ...)`
// registers before anything below transitively requires the real module.
import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

jest.mock('./outbox-send', () => ({ sendOutboxEntry: jest.fn() }))

import { drainOutboxOnce } from './outbox-drain-once'
import { sendOutboxEntry } from './outbox-send'
import type { AssetSetStatusEntry, MessageSendEntry } from './poi-outbox'
import { readPoiOutbox, resetPoiOutboxState, writePoiOutbox } from './poi-outbox-store'

const mockSendOutboxEntry = sendOutboxEntry as jest.Mock

function messageEntry(overrides: Partial<MessageSendEntry> = {}): MessageSendEntry {
	return {
		id: 'msg-1',
		kind: 'message-send',
		operationId: 'op-1',
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		targetType: 'asset',
		targetAssetId: 'asset-1',
		text: 'hello',
		...overrides,
	}
}

function statusEntry(overrides: Partial<AssetSetStatusEntry> = {}): AssetSetStatusEntry {
	return {
		id: 'status-1',
		kind: 'asset-set-status',
		operationId: 'op-1',
		createdAt: 2,
		status: 'pending',
		attempts: 0,
		statusId: 'status-available',
		...overrides,
	}
}

beforeEach(async () => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
	jest.clearAllMocks()
})

describe('drainOutboxOnce', () => {
	it('sends every queued entry, in order, when the network cooperates', async () => {
		await writePoiOutbox([messageEntry(), statusEntry()])
		mockSendOutboxEntry.mockResolvedValue(undefined)

		const result = await drainOutboxOnce({} as never)

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)
		expect(mockSendOutboxEntry.mock.calls[0][1].id).toBe('msg-1')
		expect(mockSendOutboxEntry.mock.calls[1][1].id).toBe('status-1')
		expect(result).toEqual({ drained: 2, remaining: 0 })
		expect(readPoiOutbox()).toEqual([])
	})

	it('stops at the first transport failure rather than burning every entry’s attempt against a dead link', async () => {
		await writePoiOutbox([messageEntry(), statusEntry()])
		mockSendOutboxEntry.mockRejectedValue(new Error('network down'))

		const result = await drainOutboxOnce({} as never)

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(1)
		expect(result).toEqual({ drained: 0, remaining: 2 })
		// The one attempted entry goes back to pending — a real retry queue still has it.
		expect(readPoiOutbox()[0]?.status).toBe('pending')
	})

	it('gives up on a refused entry and keeps draining the rest', async () => {
		await writePoiOutbox([messageEntry(), statusEntry()])
		mockSendOutboxEntry.mockRejectedValueOnce({ data: { code: 'FORBIDDEN', httpStatus: 403 } })
		mockSendOutboxEntry.mockResolvedValueOnce(undefined)

		const result = await drainOutboxOnce({} as never)

		expect(mockSendOutboxEntry).toHaveBeenCalledTimes(2)
		expect(result).toEqual({ drained: 1, remaining: 1 })
		expect(readPoiOutbox()[0]?.status).toBe('failed')
	})

	it('is a no-op on an empty outbox', async () => {
		const result = await drainOutboxOnce({} as never)

		expect(mockSendOutboxEntry).not.toHaveBeenCalled()
		expect(result).toEqual({ drained: 0, remaining: 0 })
	})
})
