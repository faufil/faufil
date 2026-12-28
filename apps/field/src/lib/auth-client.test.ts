import * as Keychain from 'react-native-keychain'

jest.mock('react-native-keychain', () => ({
	getGenericPassword: jest.fn(),
	setGenericPassword: jest.fn().mockResolvedValue(true),
	resetGenericPassword: jest.fn().mockResolvedValue(true),
}))

const mockedKeychain = Keychain as unknown as {
	getGenericPassword: jest.Mock
	setGenericPassword: jest.Mock
	resetGenericPassword: jest.Mock
}

import {
	clearFieldSessionCache,
	getAuthToken,
	getCachedSession,
	loadCachedToken,
} from './auth-client'

// Dates as ISO strings, not `Date` instances: that's what actually survives the
// Keychain's JSON round trip (and what a real HTTP response body already carries —
// `AuthSession`'s `Date` typing describes the client's asserted shape, not the JSON
// on the wire).
const SESSION = {
	user: {
		id: 'u1',
		name: 'A',
		email: 'a@a.com',
		emailVerified: true,
		image: null,
		twoFactorEnabled: null,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
	},
	session: { id: 's1', userId: 'u1', expiresAt: '2026-02-01T00:00:00.000Z', token: 'tok-1' },
}

beforeEach(() => {
	jest.clearAllMocks()
})

describe('loadCachedToken (the session becomes a locally persisted fact)', () => {
	it('reads nothing when the Keychain slot is empty', async () => {
		mockedKeychain.getGenericPassword.mockResolvedValue(false)
		await loadCachedToken()
		expect(getAuthToken()).toBeNull()
		expect(getCachedSession()).toBeNull()
	})

	it('parses the {token, session} payload a modern install writes', async () => {
		mockedKeychain.getGenericPassword.mockResolvedValue({
			password: JSON.stringify({ token: 'tok-1', session: SESSION }),
		})
		await loadCachedToken()
		expect(getAuthToken()).toBe('tok-1')
		expect(getCachedSession()).toEqual(SESSION)
	})

	it('migrates a legacy bare token string — read as the token, no session to show yet', async () => {
		mockedKeychain.getGenericPassword.mockResolvedValue({ password: 'bare-legacy-token' })
		await loadCachedToken()
		expect(getAuthToken()).toBe('bare-legacy-token')
		expect(getCachedSession()).toBeNull()
	})

	it('falls back to no cache at all on a Keychain read failure', async () => {
		mockedKeychain.getGenericPassword.mockRejectedValue(new Error('locked'))
		await loadCachedToken()
		expect(getAuthToken()).toBeNull()
		expect(getCachedSession()).toBeNull()
	})
})

describe('clearFieldSessionCache', () => {
	it('clears both the cached token and the cached session', async () => {
		mockedKeychain.getGenericPassword.mockResolvedValue({
			password: JSON.stringify({ token: 'tok-1', session: SESSION }),
		})
		await loadCachedToken()
		await clearFieldSessionCache()
		expect(getAuthToken()).toBeNull()
		expect(getCachedSession()).toBeNull()
		expect(mockedKeychain.resetGenericPassword).toHaveBeenCalled()
	})
})
