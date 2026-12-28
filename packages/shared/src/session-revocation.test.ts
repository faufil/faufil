import { describe, expect, it } from 'vitest'

import { extractPresentedSessionToken } from './session-revocation'

describe('extractPresentedSessionToken', () => {
	it('reads the raw token from an Authorization: Bearer header, stripping the HMAC signature', () => {
		const headers = new Headers({ authorization: 'Bearer abc123.deadbeefsignature' })
		expect(extractPresentedSessionToken(headers)).toBe('abc123')
	})

	it('reads the raw token from the Better Auth session cookie, stripping the HMAC signature', () => {
		const headers = new Headers({ cookie: 'better-auth.session_token=abc123.deadbeefsignature' })
		expect(extractPresentedSessionToken(headers)).toBe('abc123')
	})

	it('picks the session cookie out of a cookie header carrying several cookies', () => {
		const headers = new Headers({
			cookie: 'other=1; better-auth.session_token=abc123.sig; another=2',
		})
		expect(extractPresentedSessionToken(headers)).toBe('abc123')
	})

	it('prefers the Authorization header over a cookie when both are present', () => {
		const headers = new Headers({
			authorization: 'Bearer from-header.sig',
			cookie: 'better-auth.session_token=from-cookie.sig',
		})
		expect(extractPresentedSessionToken(headers)).toBe('from-header')
	})

	it('returns null when neither transport carries a token', () => {
		expect(extractPresentedSessionToken(new Headers())).toBeNull()
		expect(extractPresentedSessionToken(undefined)).toBeNull()
	})

	it('returns the value as-is when it carries no signature separator', () => {
		const headers = new Headers({ cookie: 'better-auth.session_token=unsigned-token' })
		expect(extractPresentedSessionToken(headers)).toBe('unsigned-token')
	})
})
