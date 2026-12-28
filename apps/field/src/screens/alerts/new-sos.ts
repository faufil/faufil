import type { AlertCause, AlertState } from '@faufil/domain'
import { useCallback, useEffect, useRef, useState } from 'react'

import { sortAlerts } from '../../lib/alert-order'
import { alertSeverity } from '../../lib/alert-view'

type Row = { id: string; cause: AlertCause; state: AlertState; openedAt: Date | string }

// The SOS in progress this phone had not listed when a detail was opened, the most
// urgent first. Only a SOS counts: a doubt or a low battery never pulls the reader away.
export function newSosSince<T extends Row>(
	alerts: readonly T[],
	known: ReadonlySet<string>,
	shownId: string | null,
): T[] {
	return sortAlerts(
		alerts.filter(
			(alert) =>
				alert.state !== 'closed' &&
				alertSeverity(alert.cause) === 'distress' &&
				alert.id !== shownId &&
				!known.has(alert.id),
		),
	)
}

// The ids in the list right now, kept when a detail opens.
export const knownIds = (alerts: readonly { id: string }[]): ReadonlySet<string> =>
	new Set(alerts.map((alert) => alert.id))

// The Alerte whose detail is open, the newest SOS that came in since, and coming back
// to the tab while that SOS waits shows the list, SOS first, instead of the detail left open.
export function useAlertSelection<T extends Row>(alerts: readonly T[], focused: boolean) {
	const [selected, setSelected] = useState<{ id: string; known: ReadonlySet<string> } | null>(null)
	const listed = useRef(alerts)
	listed.current = alerts
	const select = useCallback(
		(id: string | null) =>
			setSelected(id === null ? null : { id, known: knownIds(listed.current) }),
		[],
	)
	const newSos = selected && newSosSince(alerts, selected.known, selected.id)[0]
	const wasFocused = useRef(focused)
	useEffect(() => {
		const cameBack = focused && !wasFocused.current
		wasFocused.current = focused
		if (cameBack && newSos) setSelected(null)
	})
	return { shownId: selected?.id ?? null, select, newSos: newSos ?? undefined }
}
