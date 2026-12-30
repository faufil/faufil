// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { MessageSendEntry } from './poi-outbox'
import { loadPersistedPoiOutbox, resetPoiOutboxState, writePoiOutbox } from './poi-outbox-store'

const place: MessageSendEntry['location'] = {
	kind: 'point',
	lat: 44.6912,
	lon: 5.4431,
}

const entry: MessageSendEntry = {
	id: 'msg-1',
	kind: 'message-send',
	operationId: 'op-1',
	targetType: 'asset',
	targetAssetId: 'asset-1',
	text: '',
	location: place,
	createdAt: 1,
	status: 'pending',
	attempts: 0,
}

beforeEach(() => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
})

// A message written without network keeps its place across the app being closed.
it('sends a queued message with its place after the app restarts', async () => {
	await writePoiOutbox([entry])
	resetPoiOutboxState() // The app closed: the next load reads storage
	const [reloaded] = await loadPersistedPoiOutbox()

	const mutate = jest.fn(() => Promise.resolve())
	const client = { message: { send: { mutate } } } as unknown as OutboxTrpcClient
	await sendOutboxEntry(client, reloaded as MessageSendEntry)

	expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ text: '', location: place }))
})
