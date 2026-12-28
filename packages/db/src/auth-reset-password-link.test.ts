// The address a password-reset email carries, for each app that asks for one.
// No email may carry `faufil://`: any app on the phone can declare that scheme.

import {
	LEGACY_RESET_PASSWORD_DEEP_LINK,
	RESET_PASSWORD_UNIVERSAL_LINK,
	UNIVERSAL_LINK_DOMAIN,
} from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { resetPasswordEmailLink, resetPasswordTrustedOrigins } from './auth-reset-password-link'

const API = 'https://api.faufil.app/api/auth'
const WEB_ORIGINS = ['https://faufil.app', 'https://faufil.org']
const TOKEN = 'tok_123'
const EMAIL = 'ana@example.org'
const LEGACY_TARGET = `https://faufil.app/reset-password?email=ana%40example.org&token=${TOKEN}`

function betterAuthUrl(redirectTo: string): string {
	return `${API}/reset-password/${TOKEN}?callbackURL=${encodeURIComponent(redirectTo)}`
}

function emailedFor(redirectTo: string, token = TOKEN): string {
	return resetPasswordEmailLink({
		betterAuthUrl: betterAuthUrl(redirectTo),
		token,
		email: EMAIL,
		config: { webOrigins: WEB_ORIGINS },
	})
}

describe('resetPasswordEmailLink', () => {
	it("keeps App Coordination's link unchanged", () => {
		const webPage = 'https://faufil.app/reset-password?email=a%40b.c'
		expect(emailedFor(webPage)).toBe(betterAuthUrl(webPage))
	})

	it('sends an up-to-date App Terrain straight to the verified address', () => {
		expect(emailedFor(RESET_PASSWORD_UNIVERSAL_LINK)).toBe(
			`https://${UNIVERSAL_LINK_DOMAIN}/reset-password?token=${TOKEN}`,
		)
	})

	it("sends an older App Terrain still asking for faufil:// to App Coordination's page", () => {
		expect(emailedFor(LEGACY_RESET_PASSWORD_DEEP_LINK)).toBe(LEGACY_TARGET)
	})

	it.each([
		'faufil://reset-password/other',
		'faufil://reset-password?x=1',
		'FAUFIL://reset-password',
		'other-app://reset-password',
	])('never emails a custom scheme (%s)', (redirectTo) => {
		expect(emailedFor(redirectTo)).toBe(LEGACY_TARGET)
	})

	it('sends any other path of the verified domain to the one reset address', () => {
		expect(emailedFor(`https://${UNIVERSAL_LINK_DOMAIN}/verify`)).toBe(
			`${RESET_PASSWORD_UNIVERSAL_LINK}?token=${TOKEN}`,
		)
	})

	it('escapes the token', () => {
		expect(emailedFor(RESET_PASSWORD_UNIVERSAL_LINK, 'a&b')).toBe(
			`${RESET_PASSWORD_UNIVERSAL_LINK}?token=a%26b`,
		)
	})
})

describe('resetPasswordTrustedOrigins', () => {
	const base = [...WEB_ORIGINS, LEGACY_RESET_PASSWORD_DEEP_LINK]

	it('trusts the verified domain on the reset request only', () => {
		const request = new Request(`${API}/request-password-reset`, { method: 'POST' })
		expect(resetPasswordTrustedOrigins(WEB_ORIGINS, request)).toEqual([
			...base,
			`https://${UNIVERSAL_LINK_DOMAIN}`,
		])
	})

	it('still trusts it under another base path', () => {
		const request = new Request('https://api.example.org/auth/request-password-reset', {
			method: 'POST',
		})
		expect(resetPasswordTrustedOrigins(WEB_ORIGINS, request)).toContain(
			`https://${UNIVERSAL_LINK_DOMAIN}`,
		)
	})

	it.each(['sign-in/magic-link', 'sign-in/email', 'request-password-reset/x'])(
		'does not trust it on /%s',
		(path) => {
			const request = new Request(`${API}/${path}`, { method: 'POST' })
			expect(resetPasswordTrustedOrigins(WEB_ORIGINS, request)).toEqual(base)
		},
	)

	it('does not trust it on another method', () => {
		const request = new Request(`${API}/request-password-reset`, { method: 'GET' })
		expect(resetPasswordTrustedOrigins(WEB_ORIGINS, request)).toEqual(base)
	})

	it('does not trust it without a request (server-side calls, startup)', () => {
		expect(resetPasswordTrustedOrigins(WEB_ORIGINS, undefined)).toEqual(base)
	})
})
