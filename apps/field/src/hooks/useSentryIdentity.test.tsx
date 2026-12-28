import TestRenderer, { act } from 'react-test-renderer'

// Jest hoists these factories above the imports; the `mock`-prefixed bindings are the
// one exception the runtime allows a factory to close over (same convention as the
// other hook tests here).
const mockSetMonitoringUser = jest.fn()
jest.mock('../lib/monitoring', () => ({
	setMonitoringUser: (...args: unknown[]) => mockSetMonitoringUser(...args),
}))

let mockSessionData: { user: { id: string } } | null = null
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({
		session: mockSessionData,
		source: mockSessionData ? 'live' : 'none',
		isPending: false,
	}),
}))

import { useSentryIdentity } from './useSentryIdentity'

function Probe() {
	useSentryIdentity()
	return null
}

let renderer: TestRenderer.ReactTestRenderer | null = null

async function mountProbe() {
	await act(() => {
		renderer = TestRenderer.create(<Probe />)
	})
}

async function rerenderProbe() {
	// A fresh element instance forces reconciliation, so the hook re-reads the mocked
	// session — simulating better-auth's useSession re-rendering on a session change.
	await act(() => {
		renderer?.update(<Probe />)
	})
}

beforeEach(() => {
	mockSetMonitoringUser.mockClear()
	mockSessionData = null
})

afterEach(async () => {
	if (renderer) {
		const current = renderer
		await act(() => {
			current.unmount()
		})
	}
	renderer = null
})

describe('useSentryIdentity', () => {
	it('sets the internal user id on Sentry when a session is present (login)', async () => {
		mockSessionData = { user: { id: 'user-me' } }
		await mountProbe()

		expect(mockSetMonitoringUser).toHaveBeenLastCalledWith('user-me')
	})

	it('passes only the id — never an object carrying email or name', async () => {
		mockSessionData = { user: { id: 'user-me' } }
		await mountProbe()

		// The hook hands the bare id to the monitoring layer, which is the single place
		// that maps it to Sentry's `{ id }`. Nothing identifying can leak through here.
		expect(mockSetMonitoringUser).toHaveBeenCalledWith('user-me')
		expect(mockSetMonitoringUser.mock.calls.every(([arg]) => typeof arg === 'string')).toBe(true)
	})

	it('clears the identity when the session goes away (logout / account deletion)', async () => {
		mockSessionData = { user: { id: 'user-me' } }
		await mountProbe()
		mockSetMonitoringUser.mockClear()

		mockSessionData = null
		await rerenderProbe()

		expect(mockSetMonitoringUser).toHaveBeenLastCalledWith(null)
	})

	it('replaces the identity when the account changes (account switch)', async () => {
		mockSessionData = { user: { id: 'user-a' } }
		await mountProbe()
		mockSetMonitoringUser.mockClear()

		mockSessionData = { user: { id: 'user-b' } }
		await rerenderProbe()

		expect(mockSetMonitoringUser).toHaveBeenLastCalledWith('user-b')
	})

	it('does not set an identity while logged out', async () => {
		mockSessionData = null
		await mountProbe()

		expect(mockSetMonitoringUser).toHaveBeenCalledWith(null)
		expect(mockSetMonitoringUser).not.toHaveBeenCalledWith(expect.any(String))
	})
})
