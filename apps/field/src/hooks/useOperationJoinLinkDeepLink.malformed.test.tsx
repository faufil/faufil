import TestRenderer, { act } from 'react-test-renderer'

// Split out from useOperationJoinLinkDeepLink.test.tsx (file-size ratchet) —
// same mock setup as that file, duplicated because each mock is scoped to its file.
const mockProfile = { profile: { apiUrl: 'https://api.faufil.app' } }
jest.mock('../lib/server-profile', () => ({ useServerProfile: () => mockProfile }))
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

jest.mock('../lib/pending-join-link', () => ({
	persistPendingJoinLink: jest.fn(),
	loadPendingJoinLink: jest.fn(),
}))

import { useOperationJoinLinkDeepLink } from './useOperationJoinLinkDeepLink'

let hookResult: ReturnType<typeof useOperationJoinLinkDeepLink>

function Probe() {
	hookResult = useOperationJoinLinkDeepLink(null)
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
describe('useOperationJoinLinkDeepLink malformed links', () => {
	it('reports linkError instead of throwing on an invalid escape sequence', async () => {
		mockInitialUrl = 'faufil://join?id=%'
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('reports linkError for an empty id', async () => {
		mockInitialUrl = 'faufil://join?id='
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('reports linkError for a join link with no id at all', async () => {
		mockInitialUrl = 'faufil://join'
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
	})

	it('does not report linkError for a URL that belongs to a different flow', async () => {
		mockInitialUrl = 'faufil://reset-password?token=%'
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.linkError).toBeNull()
	})

	// getInitialURL and the first url event can both deliver the same
	// cold-start link; without a dedupe on the malformed branch, the second
	// delivery calls setLinkError with a fresh object, which RootNavigator's
	// effect (keyed on linkError by reference) reacts to a second time — the
	// native Alert shows stacked for what is really a single malformed link.
	it('does not re-set linkError when getInitialURL and the url event both deliver the same malformed link', async () => {
		mockInitialUrl = 'faufil://join?id=%'
		await renderProbe()
		const firstError = hookResult.linkError
		expect(firstError).toEqual({ family: 'malformed-link' })

		await act(async () => {
			mockUrlListener?.({ url: 'faufil://join?id=%' })
		})

		expect(hookResult.linkError).toBe(firstError)
	})
})
