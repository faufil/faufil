import { useEffect, useMemo, useState } from 'react'

import { type ScheduledOuting, type WireOuting, parseOuting } from '../lib/solo-outing-schedule'
import { loadSoloOuting, saveSoloOuting } from '../lib/solo-outing-store'

// The running Sortie: the server's, or, until it has answered (a restart with no
// network), the copy this phone kept.
export function useCurrentOuting(
	operationId: string,
	missionContext: { soloOuting: WireOuting | null } | undefined,
): ScheduledOuting | null {
	const [kept, setKept] = useState<{ operationId: string; outing: WireOuting } | null>(null)
	useEffect(() => {
		void loadSoloOuting(operationId).then((outing) =>
			setKept(outing ? { operationId, outing } : null),
		)
	}, [operationId])

	const fromServer = missionContext?.soloOuting
	useEffect(() => {
		if (fromServer !== undefined) void saveSoloOuting(operationId, fromServer)
	}, [operationId, fromServer])

	const wire =
		fromServer !== undefined ? fromServer : kept?.operationId === operationId ? kept.outing : null
	// Parsed once per payload, not per render: the reminders effect keys on its values.
	return useMemo(() => (wire ? parseOuting(wire) : null), [wire])
}
