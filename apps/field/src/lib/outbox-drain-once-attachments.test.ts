// Imported first so its `jest.mock('@react-native-async-storage/async-storage', ...)`
// registers before anything below transitively requires the real module.
import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

jest.mock('./outbox-send', () => ({ sendOutboxEntry: jest.fn() }))

import { drainOutboxOnce } from './outbox-drain-once'
import { sendOutboxEntry } from './outbox-send'
import type { AssetSetStatusEntry, MessageSendEntry } from './poi-outbox'
import { resetPoiOutboxState, writePoiOutbox } from './poi-outbox-store'

const photo: MessageSendEntry = {
	id: 'photo-1',
	kind: 'message-send',
	operationId: 'op-1',
	createdAt: 1,
	status: 'pending',
	attempts: 0,
	targetType: 'asset',
	targetAssetId: 'asset-1',
	text: '',
	attachments: [
		{
			id: 'f1',
			fileName: 'f1.jpg',
			mimeType: 'image/jpeg',
			name: 'a.jpg',
			size: 1,
		},
	],
}

const status: AssetSetStatusEntry = {
	id: 'status-1',
	kind: 'asset-set-status',
	operationId: 'op-1',
	createdAt: 2,
	status: 'pending',
	attempts: 0,
	statusId: 'status-available',
}

beforeEach(() => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
	jest.clearAllMocks()
})

// A photo still waiting is counted like a message still waiting: the same warning
// after the sign-out, then the wipe deletes its copy (message-attachment-files.test.ts).
it('leaves a message with files queued at sign-out and counts it in what did not go out', async () => {
	await writePoiOutbox([photo, status])
	jest.mocked(sendOutboxEntry).mockResolvedValue(undefined)

	const result = await drainOutboxOnce({} as never)

	expect(jest.mocked(sendOutboxEntry).mock.calls.map((call) => call[1].id)).toEqual(['status-1'])
	expect(result).toEqual({ drained: 1, remaining: 1 })
})
