// A magic link alone must not open a session for an account with
// two-factor authentication: whoever reads that mailbox would get in without the code.
// Better Auth's `twoFactor()` plugin only challenges `/sign-in/email` (and the username
// and phone-number sign-ins), and has no option to add a path. This hook does on
// `/magic-link/verify` what the plugin's own `after` hook does after a password
// (better-auth 1.7.31, `plugins/two-factor/index.mjs`):
//
// 1. drop the session the endpoint just created, and its cookie;
// 2. create the pending challenge: the `2fa-<id>` verification (value = user id), its
//    `2fa-attempts-2fa-<id>` counter, and the signed `two_factor` cookie, 10 minutes;
// 3. answer `{ twoFactorRedirect: true, twoFactorMethods: ['totp'] }` without a
//    `callbackURL` (App Terrain), or redirect to `/login?twoFactor=1` on the
//    `callbackURL`'s origin (App Coordination).
//
// `/two-factor/verify-totp` and `/two-factor/verify-backup-code` then read that cookie
// and open the session. These are library internals copied by hand: the tests in
// auth.magic-link-two-factor.integration.test.ts break if an upgrade changes them.
//
// Mounted as the top-level `hooks.after` of auth.ts, which Better Auth runs before any
// plugin's `after` hook. It has to run before `bearer()`'s, which would otherwise copy
// the session token into `set-auth-token` before the session is dropped here.

import { APIError, createAuthMiddleware } from 'better-auth/api'
import { deleteSessionCookie } from 'better-auth/cookies'
import { generateRandomString } from 'better-auth/crypto'

const MAGIC_LINK_VERIFY_PATH = '/magic-link/verify'
// The plugin's `twoFactorCookieMaxAge` default; auth.ts does not override it.
const TWO_FACTOR_CHALLENGE_MAX_AGE_SECONDS = 10 * 60
const TWO_FACTOR_COOKIE_NAME = 'two_factor'
// App Coordination's login page opens the code step on this query.
const COMMAND_TWO_FACTOR_PATH = '/login?twoFactor=1'

export const magicLinkTwoFactorHook = createAuthMiddleware(async (ctx) => {
	if (ctx.path !== MAGIC_LINK_VERIFY_PATH) return
	const data = ctx.context.newSession
	if (!data?.user.twoFactorEnabled) return

	deleteSessionCookie(ctx, true)
	await ctx.context.internalAdapter.deleteSession(data.session.token)
	ctx.context.setNewSession(null)

	const identifier = `2fa-${generateRandomString(20)}`
	const expiresAt = new Date(Date.now() + TWO_FACTOR_CHALLENGE_MAX_AGE_SECONDS * 1000)
	const challenge = await ctx.context.internalAdapter.createVerificationValue({
		value: data.user.id,
		identifier,
		expiresAt,
	})
	const attempts = await ctx.context.internalAdapter.createVerificationValue({
		value: '0',
		identifier: `2fa-attempts-${identifier}`,
		expiresAt,
	})
	// No session is left at this point: failing loudly is safe, sending the user to a
	// code step that cannot accept any code is not.
	if (!challenge || !attempts) {
		throw new APIError('INTERNAL_SERVER_ERROR', { message: 'failed to create the code step' })
	}
	const twoFactorCookie = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE_NAME, {
		maxAge: TWO_FACTOR_CHALLENGE_MAX_AGE_SECONDS,
	})
	await ctx.setSignedCookie(
		twoFactorCookie.name,
		identifier,
		ctx.context.secret,
		twoFactorCookie.attributes,
	)

	const callbackURL = ctx.query?.callbackURL
	if (typeof callbackURL === 'string' && callbackURL) {
		// The endpoint already checked this origin (`originCheck` on `callbackURL`).
		const origin = new URL(callbackURL, ctx.context.baseURL).origin
		throw ctx.redirect(new URL(COMMAND_TWO_FACTOR_PATH, origin).toString())
	}
	return ctx.json({ twoFactorRedirect: true, twoFactorMethods: ['totp'] })
})
