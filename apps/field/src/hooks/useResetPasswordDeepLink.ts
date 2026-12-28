// Deep link opened from the "réinitialiser le mot de passe" email, tapped on the
// device itself: `https://field.faufil.org/reset-password?token=...`.
// packages/db/src/auth-reset-password-link.ts builds it when
// ForgotPasswordScreen.tsx asks for this address as `redirectTo`. Only App Terrain can
// claim that address (AASA, assetlinks.json), unlike `faufil://`, which any app on the
// phone can declare: a token arriving through `faufil://reset-password` is ignored.
//
// A separate hook from useMagicLinkDeepLink rather than one shared listener: both
// links carry a bare `token` query param, so telling them apart requires checking
// the URL's path first — kept as two small single-purpose hooks instead of one
// hook with an internal branch, same granularity as the rest of this app's
// deep-link handling.

import { RESET_PASSWORD_UNIVERSAL_LINK } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'

import { extractDeepLinkParam } from '../lib/deep-link-param'
import type { EntryError } from '../lib/entry-error'

export interface ResetPasswordDeepLinkState {
	token: string | null
	// Set when an opened URL matches this flow's scheme but its `token`
	// doesn't decode to a usable value (missing, empty, or an invalid escape
	// sequence). Distinct from `token` staying null for a URL that belongs to a
	// different flow entirely, which is not an error.
	linkError: EntryError | null
	// Called by RootNavigator (App.tsx) once ResetPasswordScreen is done (success
	// or the user backs out) — swaps the unauthenticated stack back to Login.
	clear: () => void
}

export function useResetPasswordDeepLink(): ResetPasswordDeepLinkState {
	const [token, setToken] = useState<string | null>(null)
	const [linkError, setLinkError] = useState<EntryError | null>(null)
	// Same single-use guard as useMagicLinkDeepLink — `getInitialURL` and the
	// first `url` event can both fire for the same cold-start link.
	const handledTokensRef = useRef(new Set<string>())
	// Same dedupe as useMagicLinkDeepLink.ts's handledMalformedUrlsRef,
	// keyed by the raw URL rather than a token (a malformed URL never produces
	// one): without it, getInitialURL and the url event firing for the same
	// cold-start link each call setLinkError with a distinct object reference,
	// which RootNavigator's effect (keyed on linkError by reference) reacts to
	// twice - the native Alert for a malformed link shows stacked, doubled.
	const handledMalformedUrlsRef = useRef(new Set<string>())

	useEffect(() => {
		function handle(url: string) {
			const extracted = extractToken(url)
			if (!extracted) return
			if (extracted.status === 'malformed') {
				if (handledMalformedUrlsRef.current.has(url)) return
				handledMalformedUrlsRef.current.add(url)
				setLinkError({ family: 'malformed-link' })
				return
			}
			if (handledTokensRef.current.has(extracted.value)) return
			handledTokensRef.current.add(extracted.value)
			setToken(extracted.value)
		}

		Linking.getInitialURL().then((url) => {
			if (url) handle(url)
		})
		const subscription = Linking.addEventListener('url', ({ url }) => handle(url))
		return () => subscription.remove()
	}, [])

	return {
		token,
		linkError,
		clear: () => {
			setToken(null)
			setLinkError(null)
		},
	}
}

// Path-gated the same way useMagicLinkDeepLink.ts's extractToken is: a `/verify`
// magic-link URL must never be mistaken for this flow's token, and vice versa.
//
// Returns null for a URL that doesn't belong to this flow at all (not an
// error — some other handler owns it), and DeepLinkParamResult otherwise:
// `extractDeepLinkParam` never throws on a bad escape sequence.
function extractToken(url: string): ReturnType<typeof extractDeepLinkParam> | null {
	if (!url.startsWith(RESET_PASSWORD_UNIVERSAL_LINK)) return null
	const rest = url.slice(RESET_PASSWORD_UNIVERSAL_LINK.length)
	if (rest !== '' && !rest.startsWith('?') && !rest.startsWith('/') && !rest.startsWith('#')) {
		return null
	}
	return extractDeepLinkParam(url, 'token')
}
