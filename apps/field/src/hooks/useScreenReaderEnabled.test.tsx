import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockIsScreenReaderEnabled = jest.fn()
const mockAddEventListener = jest.fn()
const mockRemove = jest.fn()

// Full replacement, not a `jest.requireActual` spread — see
// useMagicLinkDeepLink.test.tsx's own comment for why a real `react-native` require
// crashes outside a real RN runtime. This hook only ever touches `AccessibilityInfo`.
jest.mock('react-native', () => ({
	AccessibilityInfo: {
		isScreenReaderEnabled: (...args: unknown[]) => mockIsScreenReaderEnabled(...args),
		addEventListener: (...args: unknown[]) => {
			mockAddEventListener(...args)
			return { remove: mockRemove }
		},
	},
}))

import { useScreenReaderEnabled } from './useScreenReaderEnabled'

let lastValue: boolean | undefined

function Probe() {
	lastValue = useScreenReaderEnabled()
	return null
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

describe('useScreenReaderEnabled', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		lastValue = undefined
	})

	it('defaults to false on the first render, before the async check resolves', async () => {
		mockIsScreenReaderEnabled.mockReturnValue(new Promise(() => {})) // never resolves
		await renderProbe()
		expect(lastValue).toBe(false)
	})

	it('adopts the resolved value once the async check settles', async () => {
		mockIsScreenReaderEnabled.mockResolvedValue(true)
		await renderProbe()
		await act(async () => {})
		expect(lastValue).toBe(true)
	})

	it('tracks a live toggle from OS accessibility settings', async () => {
		mockIsScreenReaderEnabled.mockResolvedValue(false)
		const renderer = await renderProbe()
		await act(async () => {})
		expect(lastValue).toBe(false)

		const [eventName, listener] = mockAddEventListener.mock.calls[0] as [
			string,
			(value: boolean) => void,
		]
		expect(eventName).toBe('screenReaderChanged')

		await act(async () => listener(true))
		expect(lastValue).toBe(true)

		await act(() => renderer.unmount())
	})

	it('unsubscribes on unmount', async () => {
		mockIsScreenReaderEnabled.mockResolvedValue(false)
		const renderer = await renderProbe()
		await act(async () => renderer.unmount())
		expect(mockRemove).toHaveBeenCalledTimes(1)
	})
})
