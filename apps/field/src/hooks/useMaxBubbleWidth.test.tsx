import { createElement } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'
import { useMaxBubbleWidth } from './useMaxBubbleWidth'

// A plain `jest.spyOn(ReactNative, 'useWindowDimensions')` only sticks
// within the file that calls it: Babel's per-file inlined `_interopRequireWildcard`
// gives every `import * as X from 'react-native'` its own copy of the module's
// namespace object (react-native has no `__esModule` marker), so a mutation in
// this test file's copy is invisible to useMaxBubbleWidth.ts's own copy. Only
// `jest.mock` intercepts the shared `require('react-native')` call itself, before
// any per-file copying happens — a Proxy (rather than `{ ...actual }`) avoids
// eagerly invoking every real getter on the module (some, like the DevMenu one,
// throw outside a native runtime).
const mockUseWindowDimensions = jest.fn()
jest.mock('react-native', () => {
	const actual = jest.requireActual('react-native')
	return new Proxy(actual, {
		get(target, prop, receiver) {
			if (prop === 'useWindowDimensions') return mockUseWindowDimensions
			return Reflect.get(target, prop, receiver)
		},
	})
})

function Probe() {
	const maxBubbleWidth = useMaxBubbleWidth()
	return createElement(Text, null, String(maxBubbleWidth))
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

function widthValueOf(renderer: TestRenderer.ReactTestRenderer): number {
	return Number(renderer.root.findByType(Text).props.children)
}

// Thin wiring test: computeMaxBubbleWidth's own math (ratio, gutter
// reservation) is already covered by message-bubble-width.test.ts. This only
// checks the hook reads the live screen width and always reserves the gutter.
describe('useMaxBubbleWidth', () => {
	it('reserves the avatar gutter on a narrow screen', async () => {
		mockUseWindowDimensions.mockReturnValue({ width: 320, height: 640, scale: 1, fontScale: 1 })

		expect(widthValueOf(await renderProbe())).toBe(212)
	})

	it('tracks a wider screen width', async () => {
		mockUseWindowDimensions.mockReturnValue({ width: 412, height: 900, scale: 1, fontScale: 1 })

		expect(widthValueOf(await renderProbe())).toBe(283)
	})
})
