// Imported first so its AsyncStorage mock registers before anything requires the real module.
import { clearMockAsyncStorage } from './async-storage-fake.test-helpers'

import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { MessageSendEntry } from './poi-outbox'
import { loadPersistedPoiOutbox, resetPoiOutboxState, writePoiOutbox } from './poi-outbox-store'

const mentions = [{ assetId: '11111111-1111-4111-8111-111111111111', start: 3, length: 16 }]

const entry: MessageSendEntry = {
	id: 'msg-1',
	kind: 'message-send',
	operationId: 'op-1',
	targetType: 'asset',
	targetAssetId: 'asset-1',
	text: 'Va @Drone de veille',
	mentions,
	createdAt: 1,
	status: 'pending',
	attempts: 0,
}

beforeEach(() => {
	resetPoiOutboxState()
	clearMockAsyncStorage()
})

// Written without network, a message keeps its mentions until it leaves.
it('sends a queued message with its mentions after the app restarts', async () => {
	await writePoiOutbox([entry])
	resetPoiOutboxState() // The app closed: the next load reads storage
	const [reloaded] = await loadPersistedPoiOutbox()

	const mutate = jest.fn(() => Promise.resolve())
	const client = { message: { send: { mutate } } } as unknown as OutboxTrpcClient
	await sendOutboxEntry(client, reloaded as MessageSendEntry)

	expect(mutate).toHaveBeenCalledWith(
		expect.objectContaining({ text: 'Va @Drone de veille', mentions }),
	)
})
