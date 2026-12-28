import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

// Split out from useMagicLinkDeepLink.test.tsx (same file-size ratchet
// precedent as this repo's other size-gated test splits) rather than grown in
// place — same mock setup as that file, duplicated because each RN-internals
// mock there is scoped to its own test file already.
const mockGetInitialURL = jest.fn()
const mockAddEventListener = jest.fn()
const mockRemove = jest.fn()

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
const mockRefetch = jest.fn()

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => ({
		magicLink: { verify: (...args: unknown[]) => mockVerify(...args) },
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

let hookResult: ReturnType<typeof useMagicLinkDeepLink>

function Probe() {
	hookResult = useMagicLinkDeepLink({ known: true, signedIn: false })
	return null
}

async function renderProbe() {
	await act(async () => {
		TestRenderer.create(createElement(Probe))
	})
}

// The intent is exported and BROWSABLE: any app on the phone, or a bare
// browser link, can hand this an invalid escape sequence. A bare `decodeURIComponent`
// used to throw straight out of this hook and crash the app.
describe('useMagicLinkDeepLink malformed links', () => {
	beforeEach(() => {
		jest.clearAllMocks()
		mockGetInitialURL.mockResolvedValue(null)
	})

	it('surfaces malformed-link and never calls verify on an invalid escape sequence', async () => {
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=%')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).not.toHaveBeenCalled()
		expect(hookResult.error).toEqual({ family: 'malformed-link' })
	})

	it('surfaces malformed-link for an empty token', async () => {
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify?token=')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).not.toHaveBeenCalled()
		expect(hookResult.error).toEqual({ family: 'malformed-link' })
	})

	it('surfaces malformed-link for a verify link with no token at all', async () => {
		mockGetInitialURL.mockResolvedValue('https://field.faufil.org/verify')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).not.toHaveBeenCalled()
		expect(hookResult.error).toEqual({ family: 'malformed-link' })
	})

	it('does not surface an error for a URL that belongs to a different flow', async () => {
		mockGetInitialURL.mockResolvedValue('faufil://reset-password?token=%')

		await renderProbe()
		await act(async () => {})

		expect(mockVerify).not.toHaveBeenCalled()
		expect(hookResult.error).toBeNull()
	})
})
