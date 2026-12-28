import { useEffect } from 'react'

import { setMonitoringUser } from '../lib/monitoring'
import { useFieldSession } from './useFieldSession'

// Keeps Sentry's user identity in lockstep with the auth session.
// Mounted once in RootNavigator (App.tsx), the one place already subscribed to session
// changes. `useSession` re-renders on every transition, so a single effect keyed on the
// user id covers each acceptance criterion:
//   • login             → id present        → setMonitoringUser(id)
//   • account switch     → id changes        → setMonitoringUser(newId) (replaces)
//   • logout / deletion  → session null      → setMonitoringUser(null) (cleared)
// Logout and account deletion both funnel through `session` becoming null, so
// neither needs its own hook here. Only the internal id crosses into Sentry
// (setMonitoringUser maps it to `{ id }`), never email or name; in dev / DSN-less
// builds setMonitoringUser is a no-op.
export function useSentryIdentity(): void {
	const { session } = useFieldSession()
	const userId = session?.user?.id ?? null

	useEffect(() => {
		setMonitoringUser(userId)
	}, [userId])
}
