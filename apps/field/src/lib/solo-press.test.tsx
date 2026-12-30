import TestRenderer, { act } from 'react-test-renderer'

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
let mockLaunch: Promise<Record<string, unknown> | undefined> = Promise.resolve(undefined)
jest.mock('./notifications', () => ({
	notificationProvider: {
		getInitialNotificationData: () => mockLaunch,
		onNotificationPress: () => () => {},
	},
}))

import { useSoloNotificationAnswer } from '../hooks/useSoloNotificationAnswer'
import { isNewSoloPress, keepSoloPress, resetSoloPress } from './solo-press'

const OUTING_ID = 'outing-1'
const press = {
	action: 'solo-check-in',
	soloOutingId: OUTING_ID,
	operationId: 'op-1',
	pressKey: 'solo-reminder-outing-1@60000',
}
const checkIn = jest.fn(async (_at: number) => undefined)

function Solo() {
	useSoloNotificationAnswer(OUTING_ID, checkIn)
	return null
}

async function mount() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Solo />)
	})
	return renderer
}

beforeEach(() => {
	mockStored.clear()
	mockLaunch = Promise.resolve(undefined)
	checkIn.mockClear()
	resetSoloPress()
})

describe('isNewSoloPress', () => {
	it('drops the same press seen a second time', () => {
		expect(isNewSoloPress(press)).toBe(true)
		expect(isNewSoloPress(press)).toBe(false)
	})

	it('takes the next notification of the same Sortie, however soon it comes', () => {
		expect(isNewSoloPress(press)).toBe(true)
		// A 1-minute interval, or the reminder of a planned end due seconds later: the same
		// trigger id, another instant.
		expect(isNewSoloPress({ ...press, pressKey: 'solo-reminder-outing-1@61000' })).toBe(true)
		expect(isNewSoloPress({ ...press, pressKey: 'solo-alarm-0-outing-1@61000' })).toBe(true)
	})

	it('takes every press of a trigger scheduled without a key', () => {
		const { pressKey: _, ...older } = press
		expect(isNewSoloPress(older)).toBe(true)
		expect(isNewSoloPress(older)).toBe(true)
	})

	it('ignores a notification that is not « Tout va bien »', () => {
		expect(isNewSoloPress({ target: 'Messages' })).toBe(false)
		expect(isNewSoloPress(undefined)).toBe(false)
	})
})

describe('keepSoloPress', () => {
	it('does not mark as seen a press it does not keep', async () => {
		await keepSoloPress({ ...press, soloOutingId: 42 })
		expect(mockStored.size).toBe(0)
		expect(isNewSoloPress(press)).toBe(true)
	})
})

// The press opens the app: the background handler and the launch notification both
// report it.
describe('a press that opens the app', () => {
	it('answers once when the background handler runs first', async () => {
		await keepSoloPress(press)
		let launch!: (data: Record<string, unknown>) => void
		mockLaunch = new Promise((resolve) => {
			launch = resolve
		})
		const renderer = await mount()
		expect(checkIn).toHaveBeenCalledTimes(1)
		await act(async () => launch(press))

		expect(checkIn).toHaveBeenCalledTimes(1)
		act(() => renderer.unmount())
	})

	it('answers once when the launch notification is read first', async () => {
		mockLaunch = Promise.resolve(press)
		const renderer = await mount()
		await act(async () => {
			await keepSoloPress(press)
		})

		expect(checkIn).toHaveBeenCalledTimes(1)
		act(() => renderer.unmount())
	})

	it('answers two presses of the same Sortie a minute apart', async () => {
		mockLaunch = Promise.resolve(press)
		const renderer = await mount()
		await act(async () => {
			await keepSoloPress(press)
		})
		const nextPress = { ...press, pressKey: 'solo-reminder-outing-1@120000' }
		await act(async () => {
			await keepSoloPress(nextPress)
		})

		expect(checkIn).toHaveBeenCalledTimes(2)
		act(() => renderer.unmount())
	})
})
