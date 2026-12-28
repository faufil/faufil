import { createElement } from 'react'
import { Platform, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseSafeAreaInsets = jest.fn()
jest.mock('react-native-safe-area-context', () => ({
	useSafeAreaInsets: () => mockUseSafeAreaInsets(),
}))

import { useSafeAreaBottomInset } from './useSafeAreaBottomInset'

function Probe() {
	const bottom = useSafeAreaBottomInset()
	return createElement(Text, null, String(bottom))
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

function bottomValueOf(renderer: TestRenderer.ReactTestRenderer): number {
	return Number(renderer.root.findByType(Text).props.children)
}

const originalPlatformOS = Platform.OS

beforeEach(() => {
	jest.clearAllMocks()
})

afterAll(() => {
	Platform.OS = originalPlatformOS
})

describe('useSafeAreaBottomInset', () => {
	it('returns the real inset on iPhone-style devices with a home indicator', async () => {
		Platform.OS = 'ios'
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 34, left: 0 })

		const renderer = await renderProbe()

		expect(bottomValueOf(renderer)).toBe(34)
	})

	it('returns the real inset on Android gesture navigation', async () => {
		Platform.OS = 'android'
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 32, left: 0 })

		const renderer = await renderProbe()

		expect(bottomValueOf(renderer)).toBe(32)
	})

	// Unlike useSafeAreaTopInset, there is no floor here — 0 is a legitimate
	// reading (no home indicator/gesture bar), on either platform.
	it('returns 0 as-is on both platforms, with no floor applied', async () => {
		mockUseSafeAreaInsets.mockReturnValue({ top: 0, right: 0, bottom: 0, left: 0 })

		Platform.OS = 'ios'
		expect(bottomValueOf(await renderProbe())).toBe(0)

		Platform.OS = 'android'
		expect(bottomValueOf(await renderProbe())).toBe(0)
	})
})
