// Better Auth flips `isPending` back to `true` on every refetch, including
// the one it runs after a `/sign-in/email` that only asked for a 2FA code. Passed
// through, that swapped RootNavigator to the splash screen, unmounted LoginScreen
// and lost its code step. Only the first read of this app run may report pending.
import { useEffect, useState } from 'react'

export function useFirstReadPending(isPending: boolean): boolean {
	const [firstReadSettled, setFirstReadSettled] = useState(!isPending)
	useEffect(() => {
		if (!isPending) setFirstReadSettled(true)
	}, [isPending])
	return isPending && !firstReadSettled
}
