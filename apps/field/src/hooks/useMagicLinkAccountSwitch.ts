// "Changer de compte" on AccountSwitchScreen: a sign-in link opened while a
// session is open. Refused while tracking or a Sortie en solo runs (same rule as a server
// switch). Otherwise the current session ends through the normal sign-out (outbox
// drained, tracking stopped, local data wiped), and useMagicLinkDeepLink verifies the
// held link only once that sign-out has returned: the session turns null midway, before
// the local wipe clears the Keychain, so `session` going away is not the signal.

import { useState } from 'react'

import { isFieldActivityInProgress } from '../lib/join-link-server'
import type { MagicLinkAccountSwitch } from './useMagicLinkDeepLink'
import { useSignOut } from './useSignOut'

export type AccountSwitchFailure = 'activity' | 'sign-out'

export function useMagicLinkAccountSwitch(
	handoff: Pick<MagicLinkAccountSwitch, 'hold' | 'accept' | 'abandon'>,
) {
	const signOut = useSignOut()
	const [checking, setChecking] = useState(false)
	const [failure, setFailure] = useState<AccountSwitchFailure | null>(null)

	async function confirm() {
		if (checking) return
		setChecking(true)
		setFailure(null)
		try {
			if (await isFieldActivityInProgress()) {
				setFailure('activity')
				return
			}
			handoff.hold()
			await signOut()
			handoff.accept()
		} catch {
			handoff.abandon()
			setFailure('sign-out')
		} finally {
			setChecking(false)
		}
	}

	return { checking, failure, confirm }
}
