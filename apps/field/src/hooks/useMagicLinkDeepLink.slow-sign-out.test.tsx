// Review — "Changer de compte" with a slow sign-out. useSignOut nulls the session
// (Better Auth's `/sign-out` atom listener) before its local wipe clears the Keychain. A
// verify sent in that gap would have its new token wiped, so nothing may reach
// `/magic-link/verify` until the whole sign-out has returned.
import { createElement, useState } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockGetInitialURL = jest.fn()
const mockAddEventListener = jest.fn()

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

jest.mock('../lib/join-link-server', () => ({ isFieldActivityInProgress: async () => false }))

// Stands for useSignOut: the session goes null first, then the wipe runs until resolved.
let endSession: () => void = () => undefined
let finishWipe: () => void = () => undefined
const mockSignOut = jest.fn(async () => {
	endSession()
	await new Promise<void>((resolve) => {
		finishWipe = resolve
	})
})
jest.mock('./useSignOut', () => ({ useSignOut: () => mockSignOut }))

import { useMagicLinkAccountSwitch } from './useMagicLinkAccountSwitch'
import { useMagicLinkDeepLink } from './useMagicLinkDeepLink'

let deepLink: ReturnType<typeof useMagicLinkDeepLink>
let accountSwitch: ReturnType<typeof useMagicLinkAccountSwitch>

function Probe() {
	const [signedIn, setSignedIn] = useState(true)
	endSession = () => setSignedIn(false)
	deepLink = useMagicLinkDeepLink({ known: true, signedIn })
	accountSwitch = useMagicLinkAccountSwitch(deepLink.accountSwitch)
	return null
}

beforeEach(() => {
	jest.clearAllMocks()
	mockGetInitialURL.mockResolvedValue(null)
	mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } }, error: null })
	mockRefetch.mockResolvedValue(undefined)
})

it('sends the held link only after the sign-out, wipe included, has returned', async () => {
	await act(async () => {
		TestRenderer.create(createElement(Probe))
	})
	const [, listener] = mockAddEventListener.mock.calls[0] as [
		string,
		(event: { url: string }) => void,
	]
	await act(async () => listener({ url: 'https://field.faufil.org/verify?token=next' }))
	expect(deepLink.accountSwitch.pending).toBe(true)

	let confirmed: Promise<void> = Promise.resolve()
	await act(async () => {
		confirmed = accountSwitch.confirm()
	})

	// Session gone, wipe still running: nothing sent yet, the splash covers the gap.
	expect(mockSignOut).toHaveBeenCalledTimes(1)
	expect(mockVerify).not.toHaveBeenCalled()
	expect(deepLink.verifying).toBe(true)

	await act(async () => {
		finishWipe()
		await confirmed
	})

	expect(mockVerify).toHaveBeenCalledTimes(1)
	expect(mockVerify).toHaveBeenCalledWith({ query: { token: 'next' } })
	expect(mockRefetch).toHaveBeenCalledTimes(1)
})
