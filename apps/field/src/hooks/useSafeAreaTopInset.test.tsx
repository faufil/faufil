import { createElement } from 'react'
import { Platform, StatusBar, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseSafeAreaInsets = jest.fn()
jest.mock('react-native-safe-area-context', () => ({
	useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}))

import { useSafeAreaTopInset } from './useSafeAreaTopInset'

function Probe() {
	const top = useSafeAreaTopInset()
	return createElement(Text, null, String(top))
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

function topValueOf(renderer: TestRenderer.ReactTestRenderer): number {
	return Number(renderer.root.findByType(Text).props.children)
}

const originalPlatformOS = Platform.OS
const originalStatusBarCurrentHeight = StatusBar.currentHeight

beforeEach(() => {
	jest.clearAllMocks()
	Platform.OS = 'android'
	StatusBar.currentHeight = 24
})

afterAll(() => {
	Platform.OS = originalPlatformOS
	StatusBar.currentHeight = originalStatusBarCurrentHeight
})

describe('useSafeAreaTopInset', () => {
	it('returns the real inset on Android when it already meets/exceeds the status bar height', async () => {
		mockUseSafeAreaInsets.mockReturnValue({ top: 40, right: 0, bottom: 0, left: 0 })
		StatusBar.currentHeight = 24

		const renderer = await renderProbe()

		expect(topValueOf(renderer)).toBe(40)
	})

	// The actual bug: a real device reported insets.top reading near
	// zero despite a visible status bar/cutout. This app never hides the
	// status bar anywhere, so insets.top can never legitimately be lower than
	// the device's own reported status bar height while it's showing.
	it('falls back to StatusBar.currentHeight on Android when insets.top reads implausibly low', async () => {
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 })
		StatusBar.currentHeight = 32

		const renderer = await renderProbe()

		expect(topValueOf(renderer)).toBe(32)
	})

	it('falls back to 0 on Android if StatusBar.currentHeight is itself unavailable', async () => {
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 })
		StatusBar.currentHeight = undefined

		const renderer = await renderProbe()

		expect(topValueOf(renderer)).toBe(0)
	})

	it('never applies the Android floor on iOS — returns the real inset as-is, even at 0', async () => {
		Platform.OS = 'ios'
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 })
		StatusBar.currentHeight = 32

		const renderer = await renderProbe()

		expect(topValueOf(renderer)).toBe(0)
	})
})
