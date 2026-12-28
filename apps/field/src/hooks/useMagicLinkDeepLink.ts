// Deep link opened from the "lien magique" email (packages/db/src/auth.ts's
// `sendMagicLink`, `metadata.client === 'field'` branch): a `https://<domain>/verify?token=...`
// Universal Link/App Link, or the legacy `faufil://verify?token=...` scheme still
// registered as a fallback. Not React Navigation's `linking` prop: the token grants a
// session directly, and `RootNavigator` switches stacks once `useSession()` picks it up.
//
// With a session open, the link waits for consent: see useHeldMagicLink.

import { UNIVERSAL_LINK_DOMAIN } from '@faufil/domain'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'

import { useAuthClient } from '../lib/auth-client'
import { extractDeepLinkParam } from '../lib/deep-link-param'
import { type EntryError, classifyEntryError } from '../lib/entry-error'
import { setMagicLinkTwoFactorPending } from '../lib/magic-link-two-factor'
import {
	type MagicLinkAccountSwitch,
	type MagicLinkSessionGate,
	useHeldMagicLink,
} from './useHeldMagicLink'

export type { MagicLinkAccountSwitch, MagicLinkSessionGate }

export interface MagicLinkDeepLinkState {
	verifying: boolean
	// The classified failure, so a network loss isn't shown as "lien invalide".
	error: EntryError | null
	// re-verifies the last-seen token, bypassing the dedupe guard. Screens only
	// offer it after a `transport` failure (`offersRetry`), when nothing reached the server.
	retry: () => void
	accountSwitch: MagicLinkAccountSwitch
}

export function useMagicLinkDeepLink(session: MagicLinkSessionGate): MagicLinkDeepLinkState {
	const [verifying, setVerifying] = useState(false)
	const [error, setError] = useState<EntryError | null>(null)
	// A token is single-use (consumed atomically server-side) — guards against
	// `getInitialURL` and the first `url` event both firing for the same cold-start link.
	const handledTokensRef = useRef(new Set<string>())
	// Same dedupe, keyed by the raw URL (a malformed URL has no token), so a
	// cold-start link delivered twice sets its error once.
	const handledMalformedUrlsRef = useRef(new Set<string>())
	// The most recently attempted (non-malformed) token, for `retry()` below.
	const lastTokenRef = useRef<string | null>(null)
	// Scoped to the active server profile, under <AuthClientProvider>.
	const authClient = useAuthClient()
	// `refetch` publishes to the store RootNavigator renders from (see below).
	// Stable across renders (Better Auth builds it once per store), so safe in the deps.
	const { refetch: refetchSession } = authClient.useSession()

	// Split out of the effect below so `retry()` skips the `handledTokensRef`
	// dedupe, which collapses duplicate deliveries, not a deliberate retry.
	const attemptVerify = useCallback(
		async (token: string) => {
			lastTokenRef.current = token
			setVerifying(true)
			setError(null)
			setMagicLinkTwoFactorPending(false)
			// `verify` and `refetchSession()` can *reject* (a timed-out fetch
			// offline). Without this try/finally, `setVerifying(false)` never ran and
			// RootNavigator's splash screen stayed up until the app was killed.
			try {
				const { data, error: verifyError } = await authClient.magicLink.verify({
					query: { token },
				})
				// An account with 2FA: no session yet, LoginScreen or
				// JoinCreateAccountScreen asks for the code.
				if (!verifyError && data && 'twoFactorRedirect' in data) {
					setMagicLinkTwoFactorPending(true)
				}
				// Better Auth's `/magic-link/verify` redirects on every error path. An
				// invalid/expired token surfaces as a non-2xx `verifyError` only because
				// nothing is mounted at the API's root, so a missing session token is
				// checked too, in case a route there ever turns that 404 into a 200.
				else if (verifyError || !data || !('session' in data) || !data.session?.token) {
					setError(
						classifyEntryError({
							error: verifyError,
							status: verifyError?.status,
						}),
					)
				} else {
					// The bearer token is already in the Keychain (the auth client's
					// `onSuccess` cached it off `set-auth-token`), but the store RootNavigator
					// renders from is still null. `authClient.getSession()` would fetch without
					// publishing: Better Auth only re-runs the session atom for a hard-coded
					// allowlist of paths (`atomListeners`), and neither `/get-session` nor
					// `/magic-link/verify` is on it. `refetch` writes straight into the store.
					await refetchSession()
				}
			} catch (thrown) {
				setError(classifyEntryError({ error: thrown }))
			} finally {
				setVerifying(false)
			}
		},
		[authClient, refetchSession],
	)
	// Received, not yet verified: waiting for the session read, or for consent.
	const held = useHeldMagicLink(session, attemptVerify, handledTokensRef)
	const holdToken = held.hold

	useEffect(() => {
		function verify(url: string) {
			const extracted = extractToken(url)
			if (!extracted) return
			// An undecodable or missing token never reaches the server: it can
			// never verify, so there is nothing to gain by trying, only a misleading
			// "transport" error where a plain "invalid link" is the honest answer.
			if (extracted.status === 'malformed') {
				if (handledMalformedUrlsRef.current.has(url)) return
				handledMalformedUrlsRef.current.add(url)
				setError({ family: 'malformed-link' })
				return
			}
			const token = extracted.value
			if (handledTokensRef.current.has(token)) return
			handledTokensRef.current.add(token)
			holdToken(token)
		}

		Linking.getInitialURL().then((url) => {
			if (url) verify(url)
		})
		const subscription = Linking.addEventListener('url', ({ url }) => verify(url))
		return () => {
			subscription.remove()
			setMagicLinkTwoFactorPending(false) // a server switch: that challenge was another server's
		}
	}, [holdToken])

	const retry = useCallback(() => {
		if (lastTokenRef.current) void attemptVerify(lastTokenRef.current)
	}, [attemptVerify])

	return {
		verifying: verifying || held.signingOut,
		error,
		retry,
		accountSwitch: held.accountSwitch,
	}
}

// Hand-rolled instead of the global `URL` API — not guaranteed available across the RN
// engines/versions this app targets, unlike this simple query-string extraction.
//
// The path check matters: the reset-password link (https too) carries a
// `token` too, and must not be verified as a magic link. Two shapes are valid.
//
// Returns null for a URL that doesn't belong to this flow at all (not an
// error — some other handler owns it), and DeepLinkParamResult otherwise:
// `extractDeepLinkParam` never throws on a bad escape sequence.
function extractToken(url: string): ReturnType<typeof extractDeepLinkParam> | null {
	const isLegacyScheme = url.startsWith('faufil://verify')
	const isUniversalLink = url.startsWith(`https://${UNIVERSAL_LINK_DOMAIN}/verify`)
	if (!isLegacyScheme && !isUniversalLink) return null
	return extractDeepLinkParam(url, 'token')
}
