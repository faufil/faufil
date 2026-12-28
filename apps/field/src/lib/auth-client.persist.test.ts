// What the real Better Auth client leaves in the Keychain after each sign-in
// path, with only `fetch` and the Keychain simulated. Responses follow Better Auth
// 1.7.31: a password or 2FA sign-in sends `set-auth-token` with `{token, user}` only,
// the `/get-session` after it sends the session with no header.
import * as Keychain from 'react-native-keychain'

jest.mock('react-native-keychain', () => {
	const store: { value: string | null } = { value: null }
	return {
		__store: store,
		getGenericPassword: jest.fn(async () =>
			store.value === null ? false : { password: store.value },
		),
		setGenericPassword: jest.fn(async (_user: string, value: string) => {
			store.value = value
			return true
		}),
		resetGenericPassword: jest.fn(async () => {
			store.value = null
			return true
		}),
	}
})

import {
	createFieldAuthClient,
	getAuthToken,
	getCachedSession,
	loadCachedToken,
	signOut,
} from './auth-client'
import type { ServerProfile } from './server-profile'

const keychain = Keychain as unknown as {
	__store: { value: string | null }
	setGenericPassword: jest.Mock
}

const PROFILE = {
	apiUrl: 'https://api.example.test',
	requestOrigin: 'https://app.example.test',
} as ServerProfile

function account(id: string) {
	const user = {
		id,
		name: id,
		email: `${id}@example.test`,
		emailVerified: true,
		image: null,
		twoFactorEnabled: null,
		createdAt: '2026-01-01T00:00:00.000Z',
		updatedAt: '2026-01-01T00:00:00.000Z',
	}
	const sessionToken = `sess-${id}`
	return {
		user,
		bearer: `${sessionToken}.sig-${id}`,
		session: {
			user,
			session: {
				id: `s-${id}`,
				userId: id,
				expiresAt: '2027-02-01T00:00:00.000Z',
				token: sessionToken,
			},
		},
	}
}

const A = account('a')
const B = account('b')

function json(body: unknown, headers: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(body), {
		status: 200,
		headers: { 'content-type': 'application/json', ...headers },
	})
}

// The account `/get-session` answers for, by the bearer token it was sent with.
function sessionFor(init?: RequestInit) {
	const auth = new Headers(init?.headers).get('authorization') ?? ''
	return [A, B].find((who) => auth === `Bearer ${who.bearer}`)?.session ?? null
}

let askCode = false
let holdGetSession: Array<() => void> = []
let heldGetSession = false
// A /get-session that renews the session sends the header again (after 24 h).
let renew = false

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const url = new URL(String(input instanceof Request ? input.url : input))
	if (url.pathname.endsWith('/get-session')) {
		const body = sessionFor(init)
		if (heldGetSession) await new Promise<void>((resolve) => holdGetSession.push(resolve))
		const who = [A, B].find((candidate) => candidate.session === body)
		return json(body, renew && who ? { 'set-auth-token': who.bearer } : {})
	}
	if (url.pathname.endsWith('/sign-in/email')) {
		const { email } = JSON.parse(String(init?.body ?? '{}')) as { email: string }
		const who = email === B.user.email ? B : A
		if (askCode) return json({ twoFactorRedirect: true })
		return json(
			{ token: who.session.session.token, user: who.user },
			{ 'set-auth-token': who.bearer },
		)
	}
	if (url.pathname.endsWith('/two-factor/verify-totp')) {
		return json({ token: A.session.session.token, user: A.user }, { 'set-auth-token': A.bearer })
	}
	if (url.pathname.endsWith('/sign-out')) return json({ success: true })
	return new Response('{}', { status: 404 })
}

async function flush() {
	for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve))
}

// Reads the Keychain back as a cold start would.
async function reread() {
	await flush()
	await loadCachedToken()
	return { token: getAuthToken(), session: getCachedSession() }
}

beforeEach(async () => {
	askCode = false
	heldGetSession = false
	renew = false
	holdGetSession = []
	keychain.__store.value = null
	global.fetch = jest.fn(fakeFetch) as unknown as typeof fetch
	await loadCachedToken()
	jest.clearAllMocks()
})

describe('the Keychain after a sign-in', () => {
	it('keeps the token and the session after a password sign-in', async () => {
		const client = createFieldAuthClient(PROFILE)
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await flush()
		await client.getSession()
		expect(await reread()).toEqual({ token: A.bearer, session: A.session })
	})

	it('keeps the token and the session after a 2FA code', async () => {
		const client = createFieldAuthClient(PROFILE)
		askCode = true
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await client.twoFactor.verifyTotp({ code: '123456' })
		await flush()
		await client.getSession()
		expect(await reread()).toEqual({ token: A.bearer, session: A.session })
	})

	it('adds the session to a bare token kept from an older version', async () => {
		keychain.__store.value = A.bearer
		await loadCachedToken()
		expect(getCachedSession()).toBeNull()
		await createFieldAuthClient(PROFILE).getSession()
		expect(await reread()).toEqual({ token: A.bearer, session: A.session })
	})

	it('writes nothing when a response changes nothing', async () => {
		const client = createFieldAuthClient(PROFILE)
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await flush()
		await client.getSession()
		await flush()
		keychain.setGenericPassword.mockClear()
		await client.getSession()
		await flush()
		expect(keychain.setGenericPassword).not.toHaveBeenCalled()
	})

	it('never pairs the session of account A with the token of account B', async () => {
		const client = createFieldAuthClient(PROFILE)
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await flush()
		// A /get-session sent with A's token, still in flight while B signs in.
		heldGetSession = true
		const lateA = client.getSession()
		await flush()
		heldGetSession = false
		await client.signIn.email({ email: B.user.email, password: 'pw' })
		await flush()
		expect(getCachedSession()).toBeNull()
		for (const resolve of holdGetSession) resolve()
		await lateA
		expect(await reread()).toEqual({ token: B.bearer, session: null })
		await client.getSession()
		expect(await reread()).toEqual({ token: B.bearer, session: B.session })
	})

	it('keeps the Keychain empty when a /get-session answers after a sign-out', async () => {
		const client = createFieldAuthClient(PROFILE)
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await flush()
		heldGetSession = true
		renew = true
		const late = client.getSession()
		await flush()
		await signOut(client)
		for (const resolve of holdGetSession) resolve()
		await late
		expect(await reread()).toEqual({ token: null, session: null })
		expect(keychain.__store.value).toBeNull()
	})

	it('writes to the Keychain in the order the responses arrived', async () => {
		const client = createFieldAuthClient(PROFILE)
		// The bare-token write of the sign-in is slow; the session write after it is not.
		const fastSet = keychain.setGenericPassword.getMockImplementation()
		keychain.setGenericPassword.mockImplementationOnce(async (user: string, value: string) => {
			await new Promise((resolve) => setTimeout(resolve, 30))
			return fastSet?.(user, value)
		})
		await client.signIn.email({ email: A.user.email, password: 'pw' })
		await client.getSession()
		await new Promise((resolve) => setTimeout(resolve, 60))
		expect(await reread()).toEqual({ token: A.bearer, session: A.session })
	})
})
