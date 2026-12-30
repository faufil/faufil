import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { onConnectivityChange, readConnectivity } from '../lib/connectivity'
import type { ConnectivityState } from '../lib/connectivity-state'
import type { OutboxEntry } from '../lib/poi-outbox'
import {
	RECEIVED_SHOWN_MS,
	type SendPill,
	type SendRow,
	internetChannel,
	sendPill,
	sendsList,
} from '../lib/sends'
import { loadSentLog, readSentLog, subscribeSentLog } from '../lib/sent-log-store'
import { useLiaisonState } from './useLiaison'

export interface SendsApi {
	pill: SendPill
	internet: 'wifi' | 'cellular' | 'offline'
	// The phone has a network, but the server does not answer (the Liaison is down).
	serverDown: boolean
	rows: () => SendRow[] // Computed when « Envois » opens, not on every render
}

// How the phone reaches internet right now: Wi-Fi, mobile data, or not at all.
export function useInternetChannel(): SendsApi['internet'] {
	const [connectivity, setConnectivity] = useState<ConnectivityState | null>(null)
	useEffect(() => {
		void readConnectivity().then(setConnectivity)
		return onConnectivityChange(setConnectivity)
	}, [])
	return internetChannel(connectivity)
}

// The channel in use, the outbox and what the server confirmed, for this Operation.
export function useSends(
	operationId: string,
	entries: readonly OutboxEntry[],
	sos = false,
): SendsApi {
	const internet = useInternetChannel()
	useEffect(() => {
		void loadSentLog()
	}, [])
	const allSent = useSyncExternalStore(subscribeSentLog, readSentLog, readSentLog)
	const log = useMemo(
		() => allSent.filter((record) => record.operationId === operationId),
		[allSent, operationId],
	)
	const own = useMemo(
		() => entries.filter((entry) => entry.operationId === operationId),
		[entries, operationId],
	)
	const liaison = useLiaisonState(true)
	const serverDown = internet !== 'offline' && liaison.status === 'lost'
	const canSend = internet !== 'offline' && !serverDown

	// « Reçu » ends by itself 2 s after the server answered.
	const [now, setNow] = useState(Date.now)
	const lastAt = log[0]?.at ?? 0
	useEffect(() => {
		const left = lastAt + RECEIVED_SHOWN_MS - Date.now()
		setNow(Date.now())
		if (left <= 0) return
		const timer = setTimeout(() => setNow(Date.now()), left)
		return () => clearTimeout(timer)
	}, [lastAt])

	const pill = sendPill({ entries: own, log, channel: internet, canSend, now, sos })
	const rows = () => sendsList(own, log, internet, Date.now())
	return { pill, internet, serverDown, rows }
}
