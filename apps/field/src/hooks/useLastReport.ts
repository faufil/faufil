// « Dernier envoi » for the open Operation, from two sources:
//
// - a send accepted since launch. Fed by the provider, which only calls back
//   on a REAL acceptance (it reads the response body: an ignored batch
//   answers 2xx, and a chronometer running through a Pause would hide a growing silence).
//   Persisting the mark is the provider's own module-level job, not this hook's.
// - the stored mark, read back for the open Operation only, so the time survives a
//   relaunch. A send accepted meanwhile always wins over it, so a slow storage read can
//   never put an older time back.
//
// Only the first source turns the transmission badge green (`hasSentSinceLaunch`).
import { useEffect, useState } from 'react'

import { lastReportAcceptedThisLaunch, loadLastReportedAt } from '../lib/last-report'
import { locationProvider } from '../lib/location'

export function useLastReport(operationId: string | null) {
	const [acceptedAt, setAcceptedAt] = useState<Date | null>(null)
	const [restoredAt, setRestoredAt] = useState<Date | null>(null)

	useEffect(() => {
		return locationProvider.onReportAccepted((at) => {
			setAcceptedAt(at)
		})
	}, [])

	useEffect(() => {
		setRestoredAt(null)
		if (!operationId) return
		// A send this process saw before the hook knew its Operation (MainTabs passes null
		// until the Assignment answers) still counts as sent since launch.
		const seenThisLaunch = lastReportAcceptedThisLaunch(operationId)
		if (seenThisLaunch) setAcceptedAt((current) => current ?? seenThisLaunch)
		let cancelled = false
		void loadLastReportedAt(operationId).then((at) => {
			if (!cancelled) setRestoredAt(at)
		})
		return () => {
			cancelled = true
		}
	}, [operationId])

	return {
		lastReportedAt: acceptedAt ?? restoredAt,
		hasSentSinceLaunch: acceptedAt != null,
	}
}
