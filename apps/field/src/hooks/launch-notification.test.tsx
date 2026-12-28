import TestRenderer, { act } from 'react-test-renderer'

// The OS hands the launch notification over once, and two hooks want it. The real
// provider is mounted here, over a native call that answers a single time.
const mockGetInitialNotification = jest.fn()

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		getInitialNotification: () => mockGetInitialNotification(),
		onForegroundEvent: () => () => {},
	},
	EventType: { PRESS: 1, ACTION_PRESS: 2 },
}))
jest.mock('../lib/solo-answer', () => ({
	onSoloAnswer: () => () => {},
	takeSoloAnswer: async () => null,
}))

import { useNotificationNavigation } from './useNotificationNavigation'
import { useSoloNotificationAnswer } from './useSoloNotificationAnswer'

const checkIn = jest.fn(async (_at: number) => undefined)
let navigation: ReturnType<typeof useNotificationNavigation>

// As in MainTabs: the Sortie sits below the navigation, so its effect runs first.
function Solo() {
	useSoloNotificationAnswer('outing-1', checkIn)
	return null
}

function Screen() {
	navigation = useNotificationNavigation()
	return <Solo />
}

async function mount() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Screen />)
	})
	return renderer
}

beforeEach(() => {
	jest.clearAllMocks()
	mockGetInitialNotification.mockResolvedValue(null)
})

describe('the notification that launched the app', () => {
	it('still opens its tab while the Sortie reads it too', async () => {
		mockGetInitialNotification.mockResolvedValueOnce({
			notification: { id: 'push', data: { target: 'Messages' } },
		})

		const renderer = await mount()

		expect(navigation.target).toBe('Messages')
		expect(checkIn).not.toHaveBeenCalled()
		act(() => renderer.unmount())
	})

	it('answers the Check-in once, and not again on a remount', async () => {
		mockGetInitialNotification.mockResolvedValueOnce({
			notification: { id: 'solo', data: { soloOutingId: 'outing-1' } },
			pressAction: { id: 'solo-check-in' },
		})

		const first = await mount()
		act(() => first.unmount())
		const second = await mount()

		expect(checkIn).toHaveBeenCalledTimes(1)
		act(() => second.unmount())
	})
})
