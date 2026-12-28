import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { MessageSendEntry } from './poi-outbox'

// The one thing `outbox-send.ts`'s `message-send` case must get
// right: it forwards the entry's own *resolved* target verbatim, rather than assuming
// `asset` the way it did before this ticket. No other kind's mapping changed, so this
// file only covers `message-send`.
function fakeTrpcClient(): { client: OutboxTrpcClient; sendMock: jest.Mock } {
	const sendMock = jest.fn(() => Promise.resolve())
	const client = { message: { send: { mutate: sendMock } } } as unknown as OutboxTrpcClient
	return { client, sendMock }
}

function messageEntry(overrides: Partial<MessageSendEntry> = {}): MessageSendEntry {
	return {
		id: 'msg-1',
		kind: 'message-send',
		operationId: 'op-1',
		targetType: 'asset',
		targetAssetId: 'asset-1',
		text: 'hello',
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

describe('sendOutboxEntry — message-send', () => {
	it('forwards an own-Moyen entry as an "asset" target', async () => {
		const { client, sendMock } = fakeTrpcClient()
		await sendOutboxEntry(client, messageEntry())

		expect(sendMock).toHaveBeenCalledWith(
			expect.objectContaining({
				id: 'msg-1',
				operationId: 'op-1',
				targetType: 'asset',
				targetAssetId: 'asset-1',
				text: 'hello',
			}),
		)
	})

	it('forwards a citation-widened entry as an "operation" target, with no Asset id', async () => {
		const { client, sendMock } = fakeTrpcClient()
		await sendOutboxEntry(
			client,
			messageEntry({
				targetType: 'operation',
				targetAssetId: undefined,
				replyToMessageId: 'm-pc',
			}),
		)

		expect(sendMock).toHaveBeenCalledWith(
			expect.objectContaining({
				targetType: 'operation',
				targetAssetId: undefined,
				replyToMessageId: 'm-pc',
			}),
		)
	})

	it('forwards a citation-widened entry as a "team" target, with the team id', async () => {
		const { client, sendMock } = fakeTrpcClient()
		await sendOutboxEntry(
			client,
			messageEntry({ targetType: 'team', targetAssetId: undefined, targetTeamId: 'team-1' }),
		)

		expect(sendMock).toHaveBeenCalledWith(
			expect.objectContaining({
				targetType: 'team',
				targetTeamId: 'team-1',
				targetAssetId: undefined,
			}),
		)
	})
})

// The entry's own position is forwarded exactly as queued,
// however long it waited: this is what makes a message written at 10:04 and
// drained at 14:12 send the 10:04 position rather than whatever `sendOutboxEntry`
// runs at.
describe('sendOutboxEntry — message-send position', () => {
	it('forwards the entry’s stale capturedAt rebuilt into a Date, not the current time', async () => {
		const { client, sendMock } = fakeTrpcClient()
		// A capture four hours in the past — an entry that sat in the outbox well
		// past its own writing, exactly the scenario the outbox exists for.
		const capturedAt = Date.now() - 4 * 60 * 60 * 1000
		await sendOutboxEntry(client, messageEntry({ lat: 44.1, lon: 5.2, capturedAt }))

		expect(sendMock).toHaveBeenCalledWith(
			expect.objectContaining({ lat: 44.1, lon: 5.2, capturedAt: new Date(capturedAt) }),
		)
	})

	it('omits the position entirely when the entry carries none (legacy entry, or queued while in Pause)', async () => {
		const { client, sendMock } = fakeTrpcClient()
		await sendOutboxEntry(client, messageEntry())

		const sentInput = sendMock.mock.calls[0]?.[0]
		expect(sentInput.lat).toBeUndefined()
		expect(sentInput.lon).toBeUndefined()
		expect(sentInput.capturedAt).toBeUndefined()
	})
})
