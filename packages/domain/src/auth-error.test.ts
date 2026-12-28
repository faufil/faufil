import { describe, expect, it } from 'vitest'

import { authErrorKey, isTransportFailure, thrownAsTransportFailure } from './auth-error'

// A scheme mismatch used to read as « Email ou mot de passe incorrect », which
// points the reader at their credentials instead of at the server they never reached.
describe('isTransportFailure', () => {
	it('recognises the synthesised error the fetch layer raises when nothing answered', () => {
		expect(
			isTransportFailure({
				status: 500,
				statusText: 'Fetch Error',
				message: 'Fetch related error',
			}),
		).toBe(true)
	})

	it("recognises React Native's own network-failure wording", () => {
		expect(isTransportFailure({ message: 'Network request failed' })).toBe(true)
	})

	it('recognises a TLS/certificate rejection', () => {
		// An HTTPS local API whose mkcert authority the device does not trust — the
		// exact trap of the opt-in HTTPS local dev server.
		expect(isTransportFailure({ message: 'SSL handshake failed' })).toBe(true)
	})

	it('does not mistake a rejected credential for an unreachable server', () => {
		expect(isTransportFailure({ status: 401, statusText: 'Unauthorized' })).toBe(false)
		expect(isTransportFailure({ status: 403, statusText: 'Forbidden' })).toBe(false)
	})

	it('is false for no error at all', () => {
		expect(isTransportFailure(null)).toBe(false)
		expect(isTransportFailure(undefined)).toBe(false)
	})
})

describe('thrownAsTransportFailure', () => {
	// The auth client resolves `{ data, error }` for every response it actually got,
	// so a rejection escaping it means the request never completed.
	it('maps a thrown Error into a transport failure', () => {
		const mapped = thrownAsTransportFailure(new Error('Network request failed'))
		expect(isTransportFailure(mapped)).toBe(true)
		expect(mapped.message).toBe('Network request failed')
	})

	it('maps a non-Error rejection too', () => {
		expect(isTransportFailure(thrownAsTransportFailure('boom'))).toBe(true)
	})
})

describe('authErrorKey', () => {
	const keys = { fallback: 'auth.generic', unreachable: 'auth.unreachable' } as const

	it('translates a wrong email or password, the same way whether the address exists', () => {
		expect(
			authErrorKey(
				{ status: 401, code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' },
				keys,
			),
		).toBe('auth.invalidCredentials')
	})

	it('translates a wrong two-factor or backup code', () => {
		expect(authErrorKey({ status: 401, code: 'INVALID_CODE' }, keys)).toBe(
			'auth.twoFactorChallengeInvalidCode',
		)
		expect(authErrorKey({ status: 401, code: 'INVALID_BACKUP_CODE' }, keys)).toBe(
			'auth.twoFactorChallengeInvalidCode',
		)
	})

	it('translates a wrong current password', () => {
		expect(authErrorKey({ status: 400, code: 'INVALID_PASSWORD' }, keys)).toBe(
			'auth.passwordIncorrect',
		)
	})

	it('translates too many attempts, from the rate limiter or the two-factor lockout', () => {
		expect(
			authErrorKey({ status: 429, message: 'Too many requests. Please try again later.' }, keys),
		).toBe('auth.tooManyAttempts')
		expect(authErrorKey({ status: 400, code: 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE' }, keys)).toBe(
			'auth.tooManyAttempts',
		)
	})

	it('keeps a server that never answered apart from a refusal', () => {
		expect(authErrorKey({ status: 500, statusText: 'Fetch Error' }, keys)).toBe('auth.unreachable')
		expect(authErrorKey(thrownAsTransportFailure(new TypeError('Failed to fetch')), keys)).toBe(
			'auth.unreachable',
		)
	})

	it('falls back to the general message for a code it does not know, never the raw message', () => {
		expect(authErrorKey({ status: 400, code: 'SOMETHING_NEW', message: 'Raw English' }, keys)).toBe(
			'auth.generic',
		)
		expect(authErrorKey({ status: 400 }, keys)).toBe('auth.generic')
	})
})
