import TestRenderer, { act } from 'react-test-renderer'

// Split out from useResetPasswordDeepLink.test.tsx (same file-size
// ratchet precedent as this repo's other size-gated test splits) rather than
// grown in place — same mock setup as that file, duplicated because each
// RN-internals mock there is scoped to its own test file already.
let mockInitialUrl: string | null = null
let mockUrlListener: ((event: { url: string }) => void) | null = null

jest.mock('react-native/Libraries/Linking/Linking', () => ({
	default: {
		getInitialURL: () => Promise.resolve(mockInitialUrl),
		addEventListener: (_event: string, listener: (payload: { url: string }) => void) => {
			mockUrlListener = listener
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
	await act(async () => {
		TestRenderer.create(<Probe />)
	})
}

beforeEach(() => {
	mockInitialUrl = null
})

// The intent is exported and BROWSABLE: any app on the phone, or a bare
// browser link, can hand this an invalid escape sequence. A bare `decodeURIComponent`
// used to throw straight out of this hook and crash the app.
describe('useResetPasswordDeepLink malformed links', () => {
	it('reports linkError instead of throwing on an invalid escape sequence', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password?token=%'
		await renderProbe()
		expect(hookResult.token).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('reports linkError for an empty token', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password?token='
		await renderProbe()
		expect(hookResult.token).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('reports linkError for a reset-password link with no token at all', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password'
		await renderProbe()
		expect(hookResult.token).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('does not report linkError for a URL that belongs to a different flow', async () => {
		mockInitialUrl = 'faufil://verify?token=%'
		await renderProbe()
		expect(hookResult.token).toBeNull()
		expect(hookResult.linkError).toBeNull()
	})

	// getInitialURL and the first url event can both deliver the same
	// cold-start link; without a dedupe on the malformed branch, the second
	// delivery calls setLinkError with a fresh object, which RootNavigator's
	// effect (keyed on linkError by reference) reacts to a second time — the
	// native Alert shows stacked for what is really a single malformed link.
	it('does not re-set linkError when getInitialURL and the url event both deliver the same malformed link', async () => {
		mockInitialUrl = 'https://field.faufil.org/reset-password?token=%'
		await renderProbe()
		const firstError = hookResult.linkError
		expect(firstError).toEqual({ family: 'malformed-link' })

		await act(async () => {
			mockUrlListener?.({ url: 'https://field.faufil.org/reset-password?token=%' })
		})

		expect(hookResult.linkError).toBe(firstError)
	})
})
