import TestRenderer, { act } from 'react-test-renderer'

// Probe-component pattern of usePositionTracking.test.tsx (no renderHook in this repo).
let mockInitialUrl: string | null = null
const mockListeners: Array<(event: { url: string }) => void> = []

// Only the `Linking` submodule: mocking all of 'react-native' drags in native-backed
// pieces (FlatList → VirtualizedList → DevMenu) that fail outside a real RN runtime.
jest.mock('react-native/Libraries/Linking/Linking', () => ({
	default: {
		getInitialURL: () => Promise.resolve(mockInitialUrl),
		addEventListener: (_event: string, handler: (e: { url: string }) => void) => {
			mockListeners.push(handler)
			return { remove: () => {} }
		},
	},
}))

import { useResetPasswordDeepLink } from './useResetPasswordDeepLink'

let hookResult: ReturnType<typeof useResetPasswordDeepLink>

function Probe() {
	hookResult = useResetPasswordDeepLink()
	return null
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe />)
	})
	return renderer
}

beforeEach(() => {
	mockInitialUrl = null
	mockListeners.length = 0
})

describe('useResetPasswordDeepLink', () => {
	it('starts with no token when the app opens with no deep link', async () => {
		await renderProbe()
		expect(hookResult.token).toBeNull()
	})

	it('captures the token from a https://field.faufil.org/reset-password cold-start URL', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password?token=abc123'
		await renderProbe()
		expect(hookResult.token).toBe('abc123')
	})

	// Any app can declare `faufil://`, so a token arriving that way is not trusted.
	// A `/verify` link belongs to the magic-link flow.
	it.each([
		'faufil://reset-password?token=abc123',
		'https://field.faufil.org/reset-password-other?token=abc123',
		'https://field.faufil.org/verify?token=xyz789',
	])('ignores %s', async (url) => {
		mockInitialUrl = url
		await renderProbe()
		expect(hookResult.token).toBeNull()
		expect(hookResult.linkError).toBeNull()
	})

	it('captures the token from a live url event fired while the app is already open', async () => {
		await renderProbe()
		expect(hookResult.token).toBeNull()

		act(() => {
			for (const listener of mockListeners) {
				listener({ url: 'https://field.faufil.org/reset-password?token=live-token' })
			}
		})
		expect(hookResult.token).toBe('live-token')
	})

	it('clear() resets the token back to null', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password?token=abc123'
		const renderer = await renderProbe()
		expect(hookResult.token).toBe('abc123')

		act(() => {
			hookResult.clear()
		})
		await act(async () => {
			renderer.update(<Probe />)
		})
		expect(hookResult.token).toBeNull()
	})
})
