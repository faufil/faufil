// Runs the Mesures du téléphone alongside position tracking (MainTabs owns
// both). Like the tracking, an unmount does not stop the native measure: only a real ending
// does (stop-tracking.ts), and a Pause « Indisponible », here.
//
// Asks the server at start and at each return to the foreground, so narrowing
// `PHONE_MEASURES_USERS` reaches the phone without a new version. Sends when JavaScript runs:
// back to the foreground and at each position or heartbeat (`lastReadingAt`), at most once a
// minute (lib/phone-measures/upload.ts).
import { useEffect, useMemo, useRef } from 'react'

import {
	phoneMeasuresClient,
	runPhoneMeasures,
	sendPhoneMeasures,
	setPhoneMeasuresSoloOuting,
	stopPhoneMeasures,
} from '../lib/phone-measures'
import { useTRPCClient } from '../lib/trpc'
import { useAppStateActive } from './useAppStateActive'

export interface PhoneMeasuresInput {
	// Null while tracking is not running for an Operation.
	operationId: string | null
	paused: boolean
	soloOutingActive: boolean
	lastReadingAt: Date | null
}

export function usePhoneMeasures({
	operationId,
	paused,
	soloOutingActive,
	lastReadingAt,
}: PhoneMeasuresInput): void {
	const trpcClient = useTRPCClient()
	const client = useMemo(() => phoneMeasuresClient(trpcClient), [trpcClient])
	const isAppActive = useAppStateActive()
	const soloRef = useRef(soloOutingActive)
	soloRef.current = soloOutingActive
	const running = operationId !== null && !paused

	useEffect(() => {
		if (paused) {
			void stopPhoneMeasures()
			return
		}
		if (!operationId || !isAppActive) return
		void runPhoneMeasures(client, operationId, soloRef.current)
	}, [client, operationId, paused, isAppActive])

	useEffect(() => {
		void setPhoneMeasuresSoloOuting(soloOutingActive)
	}, [soloOutingActive])

	const readingAt = lastReadingAt?.getTime() ?? null
	useEffect(() => {
		if (running && readingAt !== null) void sendPhoneMeasures(client)
	}, [client, running, readingAt])
}
