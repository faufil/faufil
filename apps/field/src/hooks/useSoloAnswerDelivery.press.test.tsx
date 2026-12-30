import { useEffect } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { clearMockAsyncStorage } from '../lib/async-storage-fake.test-helpers'

// One press of « Tout va bien » that opens the app reaches it twice: the background handler
// gets it, then the app reads it again as its launch notification. The real press handler,
// answer store, outbox and drain run behind it; only the notification provider, connectivity
// and the server are stand-ins.

const press = {
	action: 'solo-check-in',
	soloOutingId: 'outing-1',
	operationId: 'op-1',
	pressKey: 'solo-reminder-outing-1@60000',
}

let mockLaunch: Promise<unknown> = Promise.resolve(undefined)
const mockPressListeners = new Set<(data: unknown) => void>()
jest.mock('../lib/notifications', () => ({
	familyChannelId: () => 'c',
	notificationProvider: {
		getInitialNotificationData: () => mockLaunch,
		onNotificationPress: (listener: (data: unknown) => void) => {
			mockPressListeners.add(listener)
			return () => {
				mockPressListeners.delete(listener)
			}
		},
	},
}))
jest.mock('../lib/notifications/solo-outing', () => ({
	SOLO_CHECK_IN_ACTION_ID: 'solo-check-in',
	cancelSoloNotifications: async () => undefined,
}))
jest.mock('../lib/connectivity', () => ({ onConnectivityChange: () => () => {} }))
jest.mock('../lib/auth-client', () => ({ getAuthToken: jest.fn(), loadCachedToken: jest.fn() }))

const mockCheckIn = jest.fn((_input: unknown) => Promise.resolve())
jest.mock('../lib/trpc', () => {
	const client = { soloOuting: { checkIn: { mutate: (input: unknown) => mockCheckIn(input) } } }
	return { useTRPCClient: () => client, createFieldTrpcClient: () => client }
})

import { handleNotificationPress } from '../lib/notifications/notification-press'
import { readPoiOutbox, resetPoiOutboxState } from '../lib/poi-outbox-store'
import { claimSoloAnswers, peekSoloAnswer } from '../lib/solo-answer'
import { resetSoloPress } from '../lib/solo-press'
import { SoloAnswerDelivery } from './useSoloAnswerDelivery'
import { useSoloNotificationAnswer } from './useSoloNotificationAnswer'

let renderer: TestRenderer.ReactTestRenderer | null = null
const sectionCheckIn = jest.fn(async (_at: number) => undefined)

// The Sortie section of another Operation, open on screen.
function OtherSortie() {
	useEffect(() => claimSoloAnswers('op-2'), [])
	useSoloNotificationAnswer('outing-2', sectionCheckIn)
	return null
}

// Resolves the launch read only when the test says so: on a phone it comes after the first
// delivery has run.
function launchLater(): (data: unknown) => Promise<void> {
	let resolve!: (data: unknown) => void
	mockLaunch = new Promise((r) => {
		resolve = r
	})
	return async (data) => {
		await act(async () => resolve(data))
		await settle()
	}
}

// With an Operation open, its drain loop sends: what counts is the outbox.
function queuedCheckIns(): unknown[] {
	return readPoiOutbox().flatMap((entry) =>
		entry.kind === 'solo-check-in' ? [entry.soloOutingId] : [],
	)
}

function pressInApp(data: unknown) {
	for (const listener of mockPressListeners) listener(data)
}

async function settle() {
	for (let pass = 0; pass < 8; pass += 1) {
		await act(async () => {
			await new Promise((resolve) => setImmediate(resolve))
		})
	}
}

async function launch(withOtherSortie = false) {
	await act(async () => {
		renderer = TestRenderer.create(
			<>
				{withOtherSortie && <OtherSortie />}
				<SoloAnswerDelivery />
			</>,
		)
	})
	await settle()
}

beforeEach(() => {
	clearMockAsyncStorage()
	resetPoiOutboxState()
	resetSoloPress()
	mockCheckIn.mockClear()
	sectionCheckIn.mockClear()
	mockLaunch = Promise.resolve(undefined)
})

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
})

describe('« Tout va bien » that opens the app', () => {
	it('sends one Check-in when the background handler takes it before the launch read', async () => {
		await handleNotificationPress(press)
		const readLaunch = launchLater()
		await launch()
		expect(mockCheckIn).toHaveBeenCalledTimes(1)
		await readLaunch(press)

		expect(mockCheckIn).toHaveBeenCalledTimes(1)
		expect(await peekSoloAnswer()).toBeNull()
		expect(readPoiOutbox()).toEqual([])
	})

	it('sends one Check-in when the app reads it before the background handler runs', async () => {
		mockLaunch = Promise.resolve(press)
		await launch()
		await act(async () => {
			await handleNotificationPress(press)
		})
		await settle()

		expect(mockCheckIn).toHaveBeenCalledTimes(1)
	})

	it('is not lost to the open Sortie of another Operation', async () => {
		await handleNotificationPress(press)
		const readLaunch = launchLater()
		await launch(true)
		await readLaunch(press)
		await act(async () => pressInApp(press))
		await settle()

		expect(queuedCheckIns()).toEqual(['outing-1'])
		expect(sectionCheckIn).not.toHaveBeenCalled()
	})

	it('is not lost when the app on screen sees it first, with another Sortie open', async () => {
		await launch(true)
		await act(async () => pressInApp(press))
		await settle()
		await act(async () => {
			await handleNotificationPress(press)
		})
		await settle()

		expect(queuedCheckIns()).toEqual(['outing-1'])
		expect(sectionCheckIn).not.toHaveBeenCalled()
	})

	it('sends both presses of the same Sortie a minute apart', async () => {
		await handleNotificationPress(press)
		mockLaunch = Promise.resolve(press)
		await launch()
		await act(async () => pressInApp({ ...press, pressKey: 'solo-reminder-outing-1@120000' }))
		await settle()

		expect(mockCheckIn).toHaveBeenCalledTimes(2)
	})
})
