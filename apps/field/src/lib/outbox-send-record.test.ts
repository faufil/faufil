let mockFinishRecord: () => void = () => undefined
const mockRecordDelivered = jest.fn(
	() =>
		new Promise<void>((resolve) => {
			mockFinishRecord = resolve
		}),
)
jest.mock('./sent-log-store', () => ({
	recordDelivered: (...args: unknown[]) => mockRecordDelivered(...(args as [])),
}))

import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { MessageSendEntry } from './poi-outbox'

const client = {
	message: { send: { mutate: jest.fn(() => Promise.resolve()) } },
} as unknown as OutboxTrpcClient

const entry: MessageSendEntry = {
	id: 'msg-1',
	kind: 'message-send',
	operationId: 'op-1',
	targetType: 'asset',
	targetAssetId: 'asset-1',
	text: 'hello',
	createdAt: 1,
	status: 'pending',
	attempts: 0,
}

describe('sendOutboxEntry and the « Envois » record', () => {
	it('resolves only once the record is written, so the sign-out wipe comes after it', async () => {
		let done = false
		const sending = sendOutboxEntry(client, entry).then(() => {
			done = true
		})
		await new Promise((resolve) => setImmediate(resolve))

		expect(mockRecordDelivered).toHaveBeenCalled()
		expect(done).toBe(false)

		mockFinishRecord()
		await sending
		expect(done).toBe(true)
	})

	it('still resolves when the record fails', async () => {
		mockRecordDelivered.mockRejectedValueOnce(new Error('storage full'))

		await expect(sendOutboxEntry(client, entry)).resolves.toBeUndefined()
	})
})
