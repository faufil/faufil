// A sign-in link opened on a phone that already has a session must not switch
// accounts on its own: nothing is sent to the server until the person agrees, and a
// refusal leaves the link usable.
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockGetInitialURL = jest.fn()
const mockAddEventListener = jest.fn()

// Narrow replacement, see useMagicLinkDeepLink.test.tsx for why not the real module.
jest.mock('react-native', () => ({
	Linking: {
		getInitialURL: (...args: unknown[]) => mockGetInitialURL(...args),
		addEventListener: (...args: unknown[]) => {
			mockAddEventListener(...args)
			return { remove: () => undefined }
		},
	},
}))

const mockVerify = jest.fn()
const mockRefetch = jest.fn()

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => ({
		magicLink: { verify: (...args: unknown[]) => mockVerify(...args) },
		useSession: () => ({ refetch: (...args: unknown[]) => mockRefetch(...args) }),
	}),
}))

import { type MagicLinkSessionGate, useMagicLinkDeepLink } from './useMagicLinkDeepLink'

const LINK = 'https://field.faufil.org/verify?token=someone-else'

let latest: ReturnType<typeof useMagicLinkDeepLink>

function Probe({ gate }: { gate: MagicLinkSessionGate }) {
	latest = useMagicLinkDeepLink(gate)
	return null
}

async function render(gate: MagicLinkSessionGate) {
	let renderer: TestRenderer.ReactTestRenderer | undefined
	await act(async () => {
		renderer = TestRenderer.create(createElement(Probe, { gate }))
	})
	await act(async () => {})
	const root = renderer as TestRenderer.ReactTestRenderer
	return {
		update: async (next: MagicLinkSessionGate) => {
			await act(async () => {
				root.update(createElement(Probe, { gate: next }))
			})
			await act(async () => {})
		},
	}
}

function openWhileRunning(url: string) {
	const [, listener] = mockAddEventListener.mock.calls[0] as [
		string,
		(event: { url: string }) => void,
	]
	return act(async () => {
		listener({ url })
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockGetInitialURL.mockResolvedValue(null)
	mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } }, error: null })
	mockRefetch.mockResolvedValue(undefined)
})

describe('useMagicLinkDeepLink with a session open', () => {
	it('holds the link and asks, without verifying it', async () => {
		await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		expect(latest.accountSwitch.pending).toBe(true)
		expect(mockVerify).not.toHaveBeenCalled()
	})

	it('consent given: verifies the held link only once the sign-out has returned', async () => {
		const probe = await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		await act(async () => latest.accountSwitch.hold())
		// useSignOut nulls the session before its local wipe clears the Keychain.
		await probe.update({ known: true, signedIn: false })
		expect(mockVerify).not.toHaveBeenCalled()
		expect(latest.verifying).toBe(true)

		await act(async () => latest.accountSwitch.accept())

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'someone-else' } })
		expect(mockRefetch).toHaveBeenCalledTimes(1)
		expect(latest.accountSwitch.pending).toBe(false)
	})

	it('a session that ends some other way (revoked) lets the held link through', async () => {
		const probe = await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		await probe.update({ known: true, signedIn: false })

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'someone-else' } })
	})

	it('a sign-out that throws before closing the session keeps the question', async () => {
		await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		await act(async () => latest.accountSwitch.hold())
		await act(async () => latest.accountSwitch.abandon())

		expect(latest.accountSwitch.pending).toBe(true)
		expect(mockVerify).not.toHaveBeenCalled()
	})

	it('a sign-out that throws after closing the session drops the link', async () => {
		const probe = await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		await act(async () => latest.accountSwitch.hold())
		await probe.update({ known: true, signedIn: false })
		await act(async () => latest.accountSwitch.abandon())

		expect(mockVerify).not.toHaveBeenCalled()
		expect(latest.verifying).toBe(false)
	})

	it('declining sends nothing, keeps the session, and the same link asks again', async () => {
		const probe = await render({ known: true, signedIn: true })
		await openWhileRunning(LINK)

		await act(async () => {
			latest.accountSwitch.decline()
		})
		expect(latest.accountSwitch.pending).toBe(false)

		// A later sign-out must not pick up the declined link.
		await probe.update({ known: true, signedIn: false })
		expect(mockVerify).not.toHaveBeenCalled()

		await probe.update({ known: true, signedIn: true })
		await openWhileRunning(LINK)
		expect(latest.accountSwitch.pending).toBe(true)
		expect(mockVerify).not.toHaveBeenCalled()
	})

	it('cold start: waits for the session read, then asks if a session turns up', async () => {
		mockGetInitialURL.mockResolvedValue(LINK)
		const probe = await render({ known: false, signedIn: false })

		expect(mockVerify).not.toHaveBeenCalled()
		expect(latest.accountSwitch.pending).toBe(false)

		await probe.update({ known: true, signedIn: true })

		expect(latest.accountSwitch.pending).toBe(true)
		expect(mockVerify).not.toHaveBeenCalled()
	})

	it('cold start without a session: verifies as soon as the read settles', async () => {
		mockGetInitialURL.mockResolvedValue(LINK)
		const probe = await render({ known: false, signedIn: false })

		await probe.update({ known: true, signedIn: false })

		expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'someone-else' } })
		expect(latest.accountSwitch.pending).toBe(false)
	})
})
