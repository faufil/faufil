import { useQueryClient } from '@tanstack/react-query'

import { signOut, useAuthClient } from '../lib/auth-client'
import { clearPushRegistration, loadPushRegistration } from '../lib/notifications/device-address'
import { drainOutboxOnce } from '../lib/outbox-drain-once'
import { performLocalWipe } from '../lib/perform-local-wipe'
import { signOutWithDeregister } from '../lib/sign-out'
import { recordSignOutResidue } from '../lib/sign-out-residue-store'
import { stopPositionTracking } from '../lib/stop-tracking'
import { useTRPCClient } from '../lib/trpc'

// The field app's single logout entry point: deregister this device from the
// push registry (while still authenticated) and then destroy the session. Replaces
// bare `signOut(authClient)` at every call site so the deregister can never be
// forgotten. Best-effort — an offline logout still completes locally (see sign-out.ts).
//
// Also the account-deletion path: DeleteAccountSheet's `onDeleted` calls this same
// function (see ProfileScreen.tsx) once the server-side deletion succeeds, so wiping
// local data here covers both endings in one place, same as the older
// `clearFieldSessionCache` before it.
export function useSignOut(): () => Promise<void> {
	const authClient = useAuthClient()
	const trpcClient = useTRPCClient()
	const queryClient = useQueryClient()
	return async () => {
		// Drain the outbox first, while the session is still alive: the same
		// window `signOutWithDeregister` below exploits for `device.deregister`.
		// `performLocalWipe` at the end of this function discards the outbox outright,
		// so this is the queue's last chance to reach the server under this session's
		// own token — leaving it queued would mean the *next* person to sign in on this
		// phone (a shared-device shift change) eventually drains
		// entries that are not theirs. Best-effort and tolerant of failure (offline):
		// draining nothing must not block signing out. A failed drain records no residue
		// count at all — a `null` here means "unknown", not "zero left", and only a
		// completed drain can say how many entries didn't make it out.
		const drainResult = await drainOutboxOnce(trpcClient).catch((error) => {
			console.warn('[signOut] outbox drain failed', error)
			return null
		})
		if (drainResult) recordSignOutResidue(drainResult.remaining)
		// Logging out is one of the three real endings of tracking, and it
		// happens next: the native SDK keeps running across React unmounts now, so
		// nothing further down this function would end it, and a session destroyed
		// while the SDK still captures would leave a foreground-service notification
		// (and a headless task with a stale Operation) behind for the next shift.
		// `stopPositionTracking` swallows its own storage errors, so it can't block
		// the logout it precedes.
		await stopPositionTracking('sign-out')
		await signOutWithDeregister({
			deregister: (address) => trpcClient.device.deregister.mutate({ address }),
			loadAddress: async () => (await loadPushRegistration())?.address ?? null,
			clearAddress: clearPushRegistration,
			signOut: () => signOut(authClient),
			onError: (error) => console.warn('[signOut] device deregister failed', error),
		})
		// The in-memory react-query cache first, then everything persisted
		// (POI, Zones, roster, catalogs, the Operation, the current Assignment — see
		// `wipe-local-data.ts`) must not outlive the session it belongs to, same rule as
		// the Keychain-cached token/session it sits beside. Only reached once
		// `signOutWithDeregister` has actually completed: a failed sign-out (still
		// holding a session/token) must not silently wipe data the app would otherwise
		// still be entitled to show.
		queryClient.clear()
		await performLocalWipe()
	}
}
