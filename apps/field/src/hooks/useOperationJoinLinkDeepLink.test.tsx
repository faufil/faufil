import TestRenderer, { act } from 'react-test-renderer'

// Same Probe-component pattern as useResetPasswordDeepLink.test.tsx — see that
// file's own comment for why the whole 'react-native' module isn't mocked.
let mockInitialUrl: string | null = null
const mockListeners: Array<(event: { url: string }) => void> = []

jest.mock('react-native/Libraries/Linking/Linking', () => ({
	default: {
		getInitialURL: () => Promise.resolve(mockInitialUrl),
		addEventListener: (_event: string, handler: (e: { url: string }) => void) => {
			mockListeners.push(handler)
			return { remove: () => {} }
		},
	},
}))

const mockProfile = { profile: { apiUrl: 'https://api.faufil.app' } }
jest.mock('../lib/server-profile', () => ({ useServerProfile: () => mockProfile }))
const mockPersist = jest.fn()
jest.mock('../lib/pending-join-link', () => ({
	persistPendingJoinLink: (...args: unknown[]) => mockPersist(...args),
	loadPendingJoinLink: jest.fn(),
}))

import { useOperationJoinLinkDeepLink } from './useOperationJoinLinkDeepLink'
let hookResult: ReturnType<typeof useOperationJoinLinkDeepLink>
let probeInitialId: string | null = null

function Probe() {
	const initial = probeInitialId ? { joinLinkId: probeInitialId, serverUrl: null } : null
	hookResult = useOperationJoinLinkDeepLink(initial)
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
	probeInitialId = null
	mockPersist.mockClear()
})

describe('useOperationJoinLinkDeepLink', () => {
	it('starts with no joinLinkId when the app opens with no deep link', async () => {
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
	})

	it('captures the id from a faufil://join cold-start URL', async () => {
		mockInitialUrl = 'faufil://join?id=abc123'
		await renderProbe()
		expect(hookResult.joinLinkId).toBe('abc123')
	})

	it('captures the id from the https Universal Link shape', async () => {
		mockInitialUrl = 'https://field.faufil.org/join?id=abc123'
		await renderProbe()
		expect(hookResult.joinLinkId).toBe('abc123')
	})

	it('ignores a faufil://reset-password link — that one belongs to a different flow', async () => {
		mockInitialUrl = 'faufil://reset-password?token=xyz789'
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
	})

	it('captures the id from a live url event fired while the app is already open', async () => {
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()

		act(() => {
			for (const listener of mockListeners) {
				listener({ url: 'faufil://join?id=live-id' })
			}
		})
		expect(hookResult.joinLinkId).toBe('live-id')
	})

	it('clear() resets joinLinkId back to null', async () => {
		mockInitialUrl = 'faufil://join?id=abc123'
		const renderer = await renderProbe()
		expect(hookResult.joinLinkId).toBe('abc123')

		act(() => {
			hookResult.clear()
		})
		await act(async () => {
			renderer.update(<Probe />)
		})
		expect(hookResult.joinLinkId).toBeNull()
	})
})

describe('useOperationJoinLinkDeepLink persistence', () => {
	it('starts from a remembered intent, so a restart mid-flow does not drop it', async () => {
		probeInitialId = 'remembered-join'

		await renderProbe()

		expect(hookResult.joinLinkId).toBe('remembered-join')
	})

	it('remembers a link the moment it is opened', async () => {
		mockInitialUrl = 'https://field.faufil.org/join?id=join-42'

		await renderProbe()
		await act(async () => {})

		expect(hookResult.joinLinkId).toBe('join-42')
		expect(mockPersist).toHaveBeenCalledWith({ joinLinkId: 'join-42', serverUrl: null })
	})

	// Both endings — joined, or explicitly abandoned (the escape hatch) — go through
	// `clear`, so a consumed or dead link never resurfaces at the next launch.
	it('forgets it once the flow ends, in memory and in storage', async () => {
		probeInitialId = 'remembered-join'
		await renderProbe()

		await act(async () => {
			hookResult.clear()
		})

		expect(hookResult.joinLinkId).toBeNull()
		expect(mockPersist).toHaveBeenCalledWith(null)
	})
})
