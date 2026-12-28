import { AppState, type AppStateStatus } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

// « Tout va bien » pressed on the notification, app closed or in the background:
// the real answer store, outbox and drain run behind it; only the notification provider,
// connectivity, the app state and the server are stand-ins.

const answerData = { action: 'solo-check-in', soloOutingId: 'outing-1', operationId: 'op-1' }

let mockInitialData: unknown
let mockPressListener: ((data: unknown) => void) | undefined
jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		getInitialNotificationData: () => Promise.resolve(mockInitialData),
		onNotificationPress: (listener: (data: unknown) => void) => {
			mockPressListener = listener
			return () => {
				mockPressListener = undefined
			}
		},
	},
}))
jest.mock('../lib/notifications/solo-outing', () => ({
	SOLO_CHECK_IN_ACTION_ID: 'solo-check-in',
	cancelSoloNotifications: async () => undefined,
}))

let mockConnectivityListener: ((state: { online: boolean }) => void) | undefined
jest.mock('../lib/connectivity', () => ({
	onConnectivityChange: (listener: (state: { online: boolean }) => void) => {
		mockConnectivityListener = listener
		return () => {
			mockConnectivityListener = undefined
		}
	},
}))

const mockCheckIn = jest.fn((_input: unknown) => Promise.resolve())
jest.mock('../lib/trpc', () => {
	const client = { soloOuting: { checkIn: { mutate: (input: unknown) => mockCheckIn(input) } } }
	return { useTRPCClient: () => client }
})

import { readPoiOutbox, resetPoiOutboxState } from '../lib/poi-outbox-store'
import { peekSoloAnswer } from '../lib/solo-answer'
import { SoloAnswerDelivery } from './useSoloAnswerDelivery'

const networkDown = () => Promise.reject(new TypeError('Network request failed'))

let appStateListener: ((state: AppStateStatus) => void) | undefined
let renderer: TestRenderer.ReactTestRenderer | null = null

async function settle() {
	for (let pass = 0; pass < 5; pass += 1) {
		await act(async () => {
			await new Promise((resolve) => setImmediate(resolve))
		})
	}
}

async function mount() {
	await act(async () => {
		renderer = TestRenderer.create(<SoloAnswerDelivery />)
	})
	await settle()
}

async function fire(event: () => void) {
	await act(async () => event())
	await settle()
}

beforeEach(() => {
	clearMockAsyncStorage()
	resetPoiOutboxState()
	mockCheckIn.mockReset()
	mockCheckIn.mockResolvedValue(undefined)
	mockInitialData = undefined
	jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
		appStateListener = listener
		return { remove: () => undefined }
	})
})

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
	jest.restoreAllMocks()
})

describe('SoloAnswerDelivery', () => {
	it('sends the answer once when the app opens from the notification', async () => {
		mockInitialData = answerData

		await mount()

		expect(mockCheckIn).toHaveBeenCalledTimes(1)
		expect(mockCheckIn).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'outing-1', clientId: expect.any(String) }),
		)
		expect(await peekSoloAnswer()).toBeNull()
		expect(readPoiOutbox()).toEqual([])
	})

	it('keeps an answer pressed without network, and sends it once when the network is back', async () => {
		mockCheckIn.mockImplementation(networkDown)
		await mount()
		await fire(() => mockPressListener?.(answerData))
		expect(readPoiOutbox()).toHaveLength(1)

		mockCheckIn.mockReset()
		mockCheckIn.mockResolvedValue(undefined)
		await fire(() => mockConnectivityListener?.({ online: true }))
		await fire(() => mockConnectivityListener?.({ online: true }))

		expect(mockCheckIn).toHaveBeenCalledTimes(1)
		expect(readPoiOutbox()).toEqual([])
	})

	it('sends a waiting answer once when the app comes back to the front', async () => {
		mockCheckIn.mockImplementation(networkDown)
		mockInitialData = answerData
		await mount()
		const clientId = (mockCheckIn.mock.calls[0]?.[0] as { clientId: string }).clientId

		mockCheckIn.mockReset()
		mockCheckIn.mockResolvedValue(undefined)
		await fire(() => appStateListener?.('background'))
		expect(mockCheckIn).not.toHaveBeenCalled()
		await fire(() => appStateListener?.('active'))
		await fire(() => appStateListener?.('active'))

		expect(mockCheckIn).toHaveBeenCalledTimes(1)
		// The same Check-in as the first attempt, so the server counts it once.
		expect(mockCheckIn).toHaveBeenCalledWith(expect.objectContaining({ clientId }))
	})
})
