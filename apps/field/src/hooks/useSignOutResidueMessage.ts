import { useEffect, useRef, useState } from 'react'

import { consumeSignOutResidue } from '../lib/sign-out-residue-store'

// "la déconnexion explicite draine l'outbox avant d'effacer, et annonce le résidu
// non drainé s'il y en a." Mounted at RootNavigator (App.tsx) alongside
// useSessionRevocationWipe; reads the store useSignOut.ts wrote to the instant a *live*
// session becomes signed-out — not on cold start (nothing to announce yet) and not while
// a session is held (the message belongs to the login screen this transition leads to).
export function useSignOutResidueMessage(hasSession: boolean): number | null {
	const [residue, setResidue] = useState<number | null>(null)
	const previousHasSessionRef = useRef(hasSession)

	useEffect(() => {
		if (previousHasSessionRef.current && !hasSession) {
			setResidue(consumeSignOutResidue())
		}
		previousHasSessionRef.current = hasSession
	}, [hasSession])

	return residue
}
