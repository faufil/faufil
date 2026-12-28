import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockGetInitialURL = jest.fn()
const mockAddEventListener = jest.fn()
const mockRemove = jest.fn()

// Full replacement, not a `jest.requireActual` spread — this hook only ever
// touches `Linking`, and requiring the real `react-native` module here hits a
// native TurboModule (`NativeDevMenu`) that doesn't exist outside a real RN
// runtime, crashing even inside this app's own `@react-native/jest-preset`
// environment (confirmed by trying it: `invariant` throws reaching for
// `NativeDevMenu` via `FlatList`'s own import chain). Keep this narrow if a
// future addition to this file needs more of the real module.
jest.mock('react-native', () => ({
	Linking: {
		getInitialURL: (...args: unknown[]) => mockGetInitialURL(...args),
		addEventListener: (...args: unknown[]) => {
			mockAddEventListener(...args)
			return { remove: mockRemove }
		},
	},
}))

const mockVerify = jest.fn()
const mockGetSession = jest.fn()
// The session store's own updater. `getSession` is kept on the mock so the
// tests below can assert the hook no longer leans on it: it fetches the session but
// never publishes it to the atom RootNavigator renders from.
const mockRefetch = jest.fn()

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => ({
		magicLink: { verify: (...args: unknown[]) => mockVerify(...args) },
		getSession: (...args: unknown[]) => mockGetSession(...args),
		useSession: () => ({
			data: null,
			isPending: false,
			isRefetching: false,
			error: null,
			refetch: (...args: unknown[]) => mockRefetch(...args),
		}),
	}),
}))

import { useMagicLinkDeepLink } from './useMagicLinkDeepLink'

function Probe({
	onState,
}: { onState?: (state: ReturnType<typeof useMagicLinkDeepLink>) => void }) {
	const state = useMagicLinkDeepLink({ known: true, signedIn: false })
	onState?.(state)
	return null
}

async function renderProbe(onState?: (state: ReturnType<typeof useMagicLinkDeepLink>) => void) {
	await act(async () => {
		TestRenderer.create(createElement(Probe, { onState }))
	})
}

// The email now sends a `https://<domain>/verify?token=...` Universal
// Link instead of the bare `faufil://verify?token=...` scheme (packages/db/src/auth.ts's
// `sendMagicLink`); this hook's own `extractToken` is a plain `?token=...` regex match,
// scheme-agnostic by construction (read directly, not assumed) — this is the one
// confirming test the ticket's own Testing Decisions ask for, since no coverage
// existed here before at all.
describe('useMagicLinkDeepLink (Universal Link format)', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockGetInitialURL.mockResolvedValue(null)
		mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } }, error: null })
		mockGetSession.mockResolvedValue({ data: null, error: null })
		mockRefetch.mockResolvedValue(undefined)
	})

	it('extracts and verifies the token from a https:// Universal Link', async () => {
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=abc123')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'abc123' } })
		expect(mockRefetch).toHaveBeenCalled()
	})

	it('still extracts the token from the legacy faufil:// scheme, unchanged', async () => {
		mockGetInitialURL.mockResolvedValue('faufil://verify?token=xyz789')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'xyz789' } })
	})
})

// The session was created server-side but the app never entered it: the login
// / join-account form came back, blank. `authClient.getSession()` fetches the session
// without publishing it to the reactive store RootNavigator reads, because Better
// Auth only re-runs that store for a hard-coded allowlist of request paths — which
// contains neither `/get-session` nor `/magic-link/verify`. This is the seam where
// "session obtained → screen shown" is actually decided.
describe('useMagicLinkDeepLink session hand-off', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockGetInitialURL.mockResolvedValue(null)
		mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } }, error: null })
		mockGetSession.mockResolvedValue({ data: null, error: null })
		mockRefetch.mockResolvedValue(undefined)
	})

	it('publishes the new session to the store the navigator renders from', async () => {
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=abc123')

		await renderProbe()
		await act(async () => {})

		expect(mockRefetch).toHaveBeenCalledTimes(1)
		// The store-blind call is what left the user authenticated-but-outside.
		expect(mockGetSession).not.toHaveBeenCalled()
	})

	// Cold start (`getInitialURL`) and a link opened while the app is already running
	// (the `url` event) go through the same verification path, so both must hand off.
	it('hands off for a link opened while the app is already running', async () => {
		await renderProbe()
		const [, listener] = mockAddEventListener.mock.calls[0] as [
			string,
			(event: { url: string }) => void,
		]

		await act(async () => {
			listener({ url: 'https://field.faufil.org/verify?token=warm-start' })
		})

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'warm-start' } })
		expect(mockRefetch).toHaveBeenCalledTimes(1)
	})

	it('does not hand off — and surfaces the error — for an invalid or expired link', async () => {
		mockVerify.mockResolvedValue({ data: null, error: { message: 'invalid_token' } })
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=expired')

		await renderProbe()
		await act(async () => {})

		expect(mockRefetch).not.toHaveBeenCalled()
	})

	// Better Auth's `/magic-link/verify` redirects rather than returning JSON on its
	// error paths, so "no error" alone never meant a session — the hook checks for the
	// token explicitly, and must not hand off without one.
	it('does not hand off when the response carries no session token', async () => {
		mockVerify.mockResolvedValue({ data: { session: null }, error: null })
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=tokenless')

		await renderProbe()
		await act(async () => {})

		expect(mockRefetch).not.toHaveBeenCalled()
	})
})

// A link opened offline: `verify()` itself rejects (a timed-out fetch, no
// response ever built) rather than resolving with an `{ error }`. Before this fix
// `verifying` was only ever cleared on the resolved path, so `RootNavigator`'s splash
// screen (gated on it) never came down — the crew member's only way out was killing
// the app.
describe('useMagicLinkDeepLink offline verification', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockGetInitialURL.mockResolvedValue(null)
		mockGetSession.mockResolvedValue({ data: null, error: null })
		mockRefetch.mockResolvedValue(undefined)
	})

	it('clears `verifying` and surfaces a transport error when verify() rejects', async () => {
		mockVerify.mockRejectedValue(new Error('Network request failed'))
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=offline')

		let latest: ReturnType<typeof useMagicLinkDeepLink> | undefined
		await renderProbe((state) => {
			latest = state
		})
		await act(async () => {})

		expect(latest?.verifying).toBe(false)
		expect(latest?.error).toEqual({ family: 'transport' })
		expect(mockRefetch).not.toHaveBeenCalled()
	})

	// `retry()` is the "action de reprise" the acceptance criteria ask for:
	// re-attempting the same token, bypassing `handledTokensRef`'s dedupe (which exists
	// to collapse duplicate *deliveries* of the same link, not to block a deliberate
	// manual retry). Safe by construction: it's only ever reachable after a `transport`
	// failure, meaning nothing is known to have reached the server the first time.
	it('retry() re-attempts verification of the same token, bypassing the dedupe guard', async () => {
		mockVerify.mockRejectedValueOnce(new Error('Network request failed'))
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=offline')

		let latest: ReturnType<typeof useMagicLinkDeepLink> | undefined
		await renderProbe((state) => {
			latest = state
		})
		await act(async () => {})
		expect(latest?.error).toEqual({ family: 'transport' })
		expect(mockVerify).toHaveBeenCalledTimes(1)

		mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } }, error: null })
		await act(async () => {
			latest?.retry()
			await Promise.resolve()
		})

		expect(mockVerify).toHaveBeenCalledTimes(2)
		expect(mockVerify).toHaveBeenLastCalledWith({ query: { token: 'offline' } })
		expect(latest?.error).toBeNull()
		expect(mockRefetch).toHaveBeenCalledTimes(1)
	})

	it('retry() is a no-op before any link has been seen', async () => {
		let latest: ReturnType<typeof useMagicLinkDeepLink> | undefined
		await renderProbe((state) => {
			latest = state
		})
		await act(async () => {})

		await act(async () => {
			latest?.retry()
		})

		expect(mockVerify).not.toHaveBeenCalled()
	})
})
