// « Dernier envoi » for the open Operation, from two sources:
//
// - a send accepted since launch, fed by the provider only on a REAL acceptance (an ignored
//   batch answers 2xx). Persisting the mark is the provider's job, not this hook's.
// - the stored mark for the open Operation, so the time survives a relaunch. Read again on
//   each return to the foreground: while the screen did not exist, only the headless task
//   saw the sends, and it writes there.
//
// The newer of the two is shown. Only the first turns the badge green (`hasSentSinceLaunch`).
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

import { lastReportAcceptedThisLaunch, loadLastReportedAt } from '../lib/last-report'
import { locationProvider } from '../lib/location'

export function useLastReport(operationId: string | null) {
	const [acceptedAt, setAcceptedAt] = useState<Date | null>(null)
	const [restoredAt, setRestoredAt] = useState<Date | null>(null)

	useEffect(() => locationProvider.onReportAccepted(setAcceptedAt), [])

	useEffect(() => {
		setRestoredAt(null)
		if (!operationId) return
		// A send this process saw before the hook knew its Operation still counts.
		const seenThisLaunch = lastReportAcceptedThisLaunch(operationId)
		if (seenThisLaunch) setAcceptedAt((current) => current ?? seenThisLaunch)
		let cancelled = false
		const restore = () =>
			loadLastReportedAt(operationId).then((at) => !cancelled && setRestoredAt(at))
		void restore()
		const appState = AppState.addEventListener('change', (state) => {
			if (state === 'active') void restore()
		})
		return () => {
			cancelled = true
			appState.remove()
		}
	}, [operationId])

	const newer = acceptedAt && restoredAt && restoredAt > acceptedAt ? restoredAt : null
	return {
		lastReportedAt: newer ?? acceptedAt ?? restoredAt,
		hasSentSinceLaunch: acceptedAt != null,
	}
}
