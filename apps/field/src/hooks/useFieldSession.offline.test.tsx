// A cold start whose `/get-session` never answers (no network): the
// real Better Auth client and useFieldSession, with only `fetch` and the Keychain
// simulated. Neither case may hold the startup splash until the 15 s timeout.
import * as Keychain from 'react-native-keychain'
import TestRenderer, { act } from 'react-test-renderer'

import { AuthClientProvider, createFieldAuthClient, loadCachedToken } from '../lib/auth-client'
import type { ServerProfile } from '../lib/server-profile'
import { type FieldSessionResult, useFieldSession } from './useFieldSession'

jest.mock('react-native-keychain', () => ({
	getGenericPassword: jest.fn(),
	setGenericPassword: jest.fn().mockResolvedValue(true),
	resetGenericPassword: jest.fn().mockResolvedValue(true),
}))

const keychain = Keychain as unknown as { getGenericPassword: jest.Mock }

const PROFILE = {
	apiUrl: 'https://api.example.test',
	requestOrigin: 'https://app.example.test',
} as ServerProfile

const SESSION = {
	user: {
		id: 'u1',
		name: 'A',
		email: 'a@example.test',
		emailVerified: true,
		image: null,
		twoFactorEnabled: null,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
	},
	session: { id: 's1', userId: 'u1', expiresAt: '2027-02-01T00:00:00.000Z', token: 'sess-1' },
}

let renderer: TestRenderer.ReactTestRenderer | null = null
let latest: FieldSessionResult | null = null

function Probe() {
	latest = useFieldSession()
	return null
}

async function coldStart(keychainValue: string | null) {
	keychain.getGenericPassword.mockResolvedValue(
		keychainValue === null ? false : { password: keychainValue },
	)
	await loadCachedToken()
	const client = createFieldAuthClient(PROFILE)
	await act(async () => {
		renderer = TestRenderer.create(
			<AuthClientProvider value={client}>
				<Probe />
			</AuthClientProvider>,
		)
	})
	// Well under the 15 s request ceiling.
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 50))
	})
}

beforeEach(() => {
	latest = null
	// No network: the request never answers.
	global.fetch = jest.fn(() => new Promise<Response>(() => undefined)) as unknown as typeof fetch
})

afterEach(async () => {
	const current = renderer
	renderer = null
	if (current) await act(async () => current.unmount())
})

describe('useFieldSession at a cold start without network', () => {
	it('opens with the saved session, no splash and no sign-in', async () => {
		await coldStart(JSON.stringify({ token: 'sess-1.sig', session: SESSION }))
		expect(latest).toEqual({ session: SESSION, source: 'cached', isPending: false })
	})

	it('shows the sign-in at once when no token is saved', async () => {
		await coldStart(null)
		expect(latest).toEqual({ session: null, source: 'none', isPending: false })
	})

	it('still waits for the server with a bare token and no saved session', async () => {
		await coldStart('sess-1.sig')
		expect(latest?.isPending).toBe(true)
	})
})
