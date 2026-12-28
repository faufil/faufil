const mockStored = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStored.get(key) ?? null,
		setItem: async (key: string, value: string) => {
			mockStored.set(key, value)
		},
		removeItem: async (key: string) => {
			mockStored.delete(key)
		},
	},
}))
jest.mock('./notifications/solo-outing', () => ({
	SOLO_CHECK_IN_ACTION_ID: 'solo-check-in',
	cancelSoloNotifications: async () => undefined,
}))

import { onOutboxDrainRequested } from './outbox-retry-bus'
import type { OutboxTrpcClient } from './outbox-send'
import { readPoiOutbox, resetPoiOutboxState } from './poi-outbox-store'
import { claimSoloAnswers, keepSoloAnswer, peekSoloAnswer } from './solo-answer'
import { deliverSoloAnswer } from './solo-answer-delivery'

const mockCheckIn = jest.fn(async (_input: unknown) => undefined)
const client = { soloOuting: { checkIn: { mutate: mockCheckIn } } } as unknown as OutboxTrpcClient
const press = () =>
	keepSoloAnswer({ action: 'solo-check-in', soloOutingId: 'outing', operationId: 'op' })

beforeEach(() => {
	mockStored.clear()
	mockCheckIn.mockReset()
	resetPoiOutboxState()
})

describe('deliverSoloAnswer', () => {
	it('sends the answer when no Operation is open', async () => {
		await press()
		await deliverSoloAnswer(client)
		expect(mockCheckIn).toHaveBeenCalledWith(expect.objectContaining({ id: 'outing' }))
		expect(await peekSoloAnswer()).toBeNull()
		expect(readPoiOutbox()).toEqual([])
	})

	it('keeps it in the outbox with no network, and sends it on a later pass', async () => {
		mockCheckIn.mockRejectedValueOnce(new TypeError('Network request failed'))
		await press()
		await deliverSoloAnswer(client)
		expect(readPoiOutbox()).toHaveLength(1)
		await deliverSoloAnswer(client)
		expect(readPoiOutbox()).toEqual([])
		expect(mockCheckIn).toHaveBeenCalledTimes(2)
	})

	it('leaves it to the Sortie section of its own Operation', async () => {
		const release = claimSoloAnswers('op')
		await press()
		await deliverSoloAnswer(client)
		release()
		expect(await peekSoloAnswer()).not.toBeNull()
		expect(readPoiOutbox()).toEqual([])
		expect(mockCheckIn).not.toHaveBeenCalled()
	})

	it('hands it to the drain loop of another open Operation', async () => {
		const release = claimSoloAnswers('other')
		const drain = jest.fn()
		const unsubscribe = onOutboxDrainRequested(drain)
		await press()
		await deliverSoloAnswer(client)
		release()
		unsubscribe()
		expect(readPoiOutbox()).toHaveLength(1)
		expect(drain).toHaveBeenCalled()
		expect(mockCheckIn).not.toHaveBeenCalled()
	})
})
