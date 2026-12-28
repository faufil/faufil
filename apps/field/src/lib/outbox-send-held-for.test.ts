import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import type { MessageSendEntry } from './poi-outbox'

// A duration, not a clock time: a phone whose clock is off by an
// hour still sends how long the message waited, and the server subtracts it from its
// own clock. Both lanes (with and without files) send through `sendOutboxEntry`.
describe('sendOutboxEntry — message-send heldForMs', () => {
	afterEach(() => jest.useRealTimers())

	it('sends how long the entry has waited, recomputed at each attempt', async () => {
		jest.useFakeTimers({ now: new Date('2026-12-23T17:31:00Z') })
		const sendMock = jest.fn(() => Promise.resolve())
		const client = { message: { send: { mutate: sendMock } } } as unknown as OutboxTrpcClient
		const entry: MessageSendEntry = {
			id: 'msg-1',
			kind: 'message-send',
			operationId: 'op-1',
			targetType: 'operation',
			text: 'Victime prise en charge',
			createdAt: new Date('2026-12-23T14:31:00Z').getTime(),
			status: 'pending',
			attempts: 0,
		}

		await sendOutboxEntry(client, entry)
		jest.setSystemTime(new Date('2026-12-23T17:41:00Z'))
		await sendOutboxEntry(client, entry)

		const sent = sendMock.mock.calls as unknown as [{ heldForMs: number }][]
		expect(sent[0]?.[0].heldForMs).toBe(3 * 60 * 60 * 1000)
		expect(sent[1]?.[0].heldForMs).toBe((3 * 60 + 10) * 60 * 1000)
	})
})
