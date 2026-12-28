import { useSyncExternalStore } from 'react'

// The server answered a magic link with `{ twoFactorRedirect: true }`: the
// account has 2FA and the session only opens once its code is given. Set by
// useMagicLinkDeepLink, read by the two signed-out screens a magic link can land on
// (LoginScreen, JoinCreateAccountScreen) so they show the code step. A module store
// rather than a prop: those screens sit three components below the hook.
//
// In memory only: the pending challenge is a cookie the server forgets after
// 10 minutes, so there is nothing worth keeping across a restart.
let pending = false
const listeners = new Set<() => void>()

export function setMagicLinkTwoFactorPending(value: boolean): void {
	if (pending === value) return
	pending = value
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function useMagicLinkTwoFactorPending(): boolean {
	return useSyncExternalStore(subscribe, () => pending)
}
