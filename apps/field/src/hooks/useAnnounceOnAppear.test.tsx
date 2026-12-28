import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockAnnounceWithOptions = jest.fn()
let mockPlatformOS: 'ios' | 'android' = 'ios'

// Full replacement — see useMagicLinkDeepLink.test.tsx's own comment for why a real
// `react-native` require crashes outside a real RN runtime. `Platform.OS` is a getter so
// each test can flip it without re-requiring the module.
jest.mock('react-native', () => ({
	Platform: {
		get OS() {
			return mockPlatformOS
		},
	},
	AccessibilityInfo: {
		announceForAccessibilityWithOptions: (...args: unknown[]) => mockAnnounceWithOptions(...args),
	},
}))

import { type AnnouncementTone, useAnnounceOnAppear } from './useAnnounceOnAppear'

function Probe({ message, tone }: { message: string | null; tone?: AnnouncementTone }) {
	useAnnounceOnAppear(message, tone)
	return null
}

async function renderProbe(message: string | null, tone?: AnnouncementTone) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(createElement(Probe, { message, tone }))
	})
	return renderer
}

describe('useAnnounceOnAppear', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockPlatformOS = 'ios'
	})

	it('announces a new message on iOS, defaulting to the polite/low priority', async () => {
		await renderProbe('Moyen indisponible')
		expect(mockAnnounceWithOptions).toHaveBeenCalledWith('Moyen indisponible', { priority: 'low' })
	})

	it('maps the assertive tone to high priority', async () => {
		await renderProbe('Liaison perdue', 'assertive')
		expect(mockAnnounceWithOptions).toHaveBeenCalledWith('Liaison perdue', { priority: 'high' })
	})

	it('does nothing while there is no message', async () => {
		await renderProbe(null)
		expect(mockAnnounceWithOptions).not.toHaveBeenCalled()
	})

	// Android gets its announcement from `accessibilityLiveRegion` on the
	// surface's own container; calling this too would double-announce.
	it('does nothing on Android', async () => {
		mockPlatformOS = 'android'
		await renderProbe('Moyen indisponible')
		expect(mockAnnounceWithOptions).not.toHaveBeenCalled()
	})

	it('does not re-announce the same message on an unrelated re-render', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(createElement(Probe, { message: 'Pause active' }))
		})
		expect(mockAnnounceWithOptions).toHaveBeenCalledTimes(1)

		await act(async () => {
			renderer.update(createElement(Probe, { message: 'Pause active' }))
		})
		expect(mockAnnounceWithOptions).toHaveBeenCalledTimes(1)
	})

	it('announces again when the message content actually changes', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(async () => {
			renderer = TestRenderer.create(createElement(Probe, { message: 'Destination A' }))
		})
		await act(async () => {
			renderer.update(createElement(Probe, { message: 'Destination B' }))
		})
		expect(mockAnnounceWithOptions).toHaveBeenCalledTimes(2)
		expect(mockAnnounceWithOptions).toHaveBeenLastCalledWith('Destination B', { priority: 'low' })
	})
})
