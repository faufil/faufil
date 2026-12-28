// A sign-in link received by useMagicLinkDeepLink is only sent to the server on
// a phone with no open session. With one, the verify response would replace it without
// a word: anyone could send their own link to someone else and move that phone onto
// their account in one tap. So the token is held (`pending`) until AccountSwitchScreen
// gets an explicit yes, which signs out through the normal path.
//
// The link goes out only once that whole sign-out has returned (`accept`), not as soon as
// the session turns null: useSignOut nulls it before the local wipe clears the Keychain,
// and a verify answered in between would have its new token wiped with the old data.
// A session that ends some other way (revoked) lets the link through once it is gone.

import { type MutableRefObject, useCallback, useEffect, useRef, useState } from 'react'

// What the hook needs to know about the session before verifying anything. `known:
// false` while the first read is in flight (cold start): a link that arrives then waits,
// so a phone that turns out to be signed in is still asked first.
export interface MagicLinkSessionGate {
	known: boolean
	signedIn: boolean
}

// `hold` before signing out, then `accept` once the sign-out has fully returned, or
// `abandon` if it threw. `decline` forgets the link, unsent.
export interface MagicLinkAccountSwitch {
	pending: boolean
	decline: () => void
	hold: () => void
	accept: () => void
	abandon: () => void
}

export function useHeldMagicLink(
	session: MagicLinkSessionGate,
	send: (token: string) => Promise<void>,
	// useMagicLinkDeepLink's dedupe set: a declined token leaves it, so it can ask again.
	handledTokensRef: MutableRefObject<Set<string>>,
) {
	const [heldToken, setHeldToken] = useState<string | null>(null)
	// Consent given, sign-out under way: the token waits even once the session is null.
	const [switching, setSwitching] = useState(false)
	const signedInRef = useRef(session.signedIn)
	signedInRef.current = session.signedIn

	useEffect(() => {
		if (!heldToken || !session.known || session.signedIn || switching) return
		setHeldToken(null)
		void send(heldToken)
	}, [heldToken, session.known, session.signedIn, switching, send])

	const decline = useCallback(() => {
		// Unsent, so still valid: opening the same link again asks again.
		if (heldToken) handledTokensRef.current.delete(heldToken)
		setHeldToken(null)
	}, [heldToken, handledTokensRef])
	const hold = useCallback(() => setSwitching(true), [])
	const accept = useCallback(() => setSwitching(false), [])
	// A sign-out that threw with the session still open keeps the question on screen; one
	// that threw halfway (session gone, wipe unfinished) drops the link rather than sign
	// the next account into half-wiped data.
	const abandon = useCallback(() => {
		if (!signedInRef.current) decline()
		setSwitching(false)
	}, [decline])

	const accountSwitch: MagicLinkAccountSwitch = {
		pending: heldToken !== null && session.known && session.signedIn,
		decline,
		hold,
		accept,
		abandon,
	}
	// `signingOut` covers the gap between the session ending and the link going out.
	return { hold: setHeldToken, signingOut: switching && !session.signedIn, accountSwitch }
}
