import { useEffect, useRef, useState } from 'react'

interface OperationRead {
	data?: { status?: string } | null
	refetch: () => Promise<{ data?: { status?: string } | null }>
}

// The closure of the Operation ends its Sorties en solo on the server: the
// phone drops the Sortie and its reminders at once (`endPending`), and says why when one was
// still showing (`endedByClosure`). What ran is frozen at the closure, so the refreshed context
// (no Sortie any more) does not erase the reason.
//
// `field.missionContext` and `operation.get` poll each at its own pace, and the context is also
// refreshed on `alert.changed`: the Sortie can leave the context while the Operation still reads
// ACTIVE. When it leaves without an end asked here, the Operation is read again before deciding
// whether the closure ended it or the PC did.
export function useSoloClosure(
	outingId: string | null,
	endAsked: boolean,
	operation: OperationRead,
): { endPending: boolean; endedByClosure: boolean } {
	const closed = operation.data?.status === 'CLOSED'
	const [running, setRunning] = useState(false)
	const refetchRef = useRef(operation.refetch)
	refetchRef.current = operation.refetch

	useEffect(() => {
		if (closed) return
		if (outingId !== null) {
			setRunning(!endAsked)
			return
		}
		if (!running) return
		let cancelled = false
		void refetchRef.current().then(
			(result) => {
				if (!cancelled && result.data?.status !== 'CLOSED') setRunning(false)
			},
			() => {
				if (!cancelled) setRunning(false)
			},
		)
		return () => {
			cancelled = true
		}
	}, [outingId, endAsked, closed, running])

	return { endPending: endAsked || closed, endedByClosure: closed && running }
}
