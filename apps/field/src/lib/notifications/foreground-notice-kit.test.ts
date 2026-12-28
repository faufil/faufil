const mockOnForegroundEvent = jest.fn()

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: { onForegroundEvent: (...args: unknown[]) => mockOnForegroundEvent(...args) },
	EventType: { PRESS: 1, DELIVERED: 3 },
}))

import { Platform } from 'react-native'

import { listenForegroundNotices } from './foreground-notice-kit'

const previousOS = Platform.OS

afterEach(() => {
	Platform.OS = previousOS
	jest.clearAllMocks()
})

describe('listenForegroundNotices', () => {
	const delivered = {
		id: 'msg-1',
		title: 'Urgent : PC',
		body: 'Rejoignez le poste',
		data: { target: 'Messages' },
		ios: { foregroundPresentationOptions: { banner: false } },
	}

	it('hands the app a notification iOS showed without a banner', () => {
		const listener = jest.fn()
		listenForegroundNotices(listener)
		const onEvent = mockOnForegroundEvent.mock.calls[0]?.[0]
		onEvent({ type: 1, detail: { notification: delivered } }) // a press, not a delivery
		onEvent({ type: 3, detail: { notification: delivered } })
		expect(listener).toHaveBeenCalledTimes(1)
		expect(listener).toHaveBeenCalledWith(
			expect.objectContaining({ title: 'Urgent : PC', data: { target: 'Messages' } }),
		)
	})

	it('does not listen on Android', () => {
		Platform.OS = 'android'
		listenForegroundNotices(jest.fn())
		expect(mockOnForegroundEvent).not.toHaveBeenCalled()
	})
})
