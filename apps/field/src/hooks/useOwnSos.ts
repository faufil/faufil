import { useEffect, useState } from 'react'

import { type OwnSos, loadOwnSos, ownSosFromAlerts, persistOwnSos } from '../lib/own-sos'
import type { OutboxEntry } from '../lib/poi-outbox'
import { resolveKeptSosView } from '../lib/sos-kept-view'
import type { ActiveAlertView, SosView } from '../lib/sos-state'

interface MissionContextResult {
	data?: { activeAlerts: readonly ActiveAlertView[] }
	dataUpdatedAt: number
}

// The crew member's SOS kept on the phone: read at mount and each time a SOS leaves
// the outbox (`alert.raiseSos` wrote it, outbox-send.ts), rewritten from every new
// `field.missionContext` answer (SOS lifted or absent: forgotten). The newer of the two
// decides what the screen shows; the kept one stands in only until the server answers.
// Returns the SOS view `useSos` shows.
export function useOwnSos(
	operationId: string,
	{ data, dataUpdatedAt: answeredAt }: MissionContextResult,
	entries: readonly OutboxEntry[],
): SosView {
	const [own, setOwn] = useState<OwnSos | null>(null)
	const activeAlerts = data?.activeAlerts

	const queuedSos = entries.filter((entry) => entry.kind === 'sos-raise').length
	useEffect(() => {
		if (queuedSos === 0) void loadOwnSos().then(setOwn)
	}, [queuedSos])

	// biome-ignore lint/correctness/useExhaustiveDependencies: one write per server answer, keyed on its time
	useEffect(() => {
		if (!activeAlerts || answeredAt === 0) return
		const next = ownSosFromAlerts(operationId, activeAlerts, answeredAt)
		setOwn((current) => (current && current.savedAt > answeredAt ? current : next))
		void loadOwnSos().then((kept) => {
			if (kept && kept.savedAt > answeredAt) return // written after this answer left
			persistOwnSos(next).catch(() => undefined) // best-effort
		})
	}, [answeredAt, operationId])

	const mine = own?.operationId === operationId ? own : null
	const serverNewer = activeAlerts !== undefined && answeredAt >= (mine?.savedAt ?? 0)
	return resolveKeptSosView(serverNewer ? activeAlerts : undefined, entries, operationId, mine)
}
