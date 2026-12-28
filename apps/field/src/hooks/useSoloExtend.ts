import { generateId } from '@faufil/domain'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClockTime } from '../lib/format-clock-time'
import { pendingExtensionEnd, refusedExtensionIds } from '../lib/solo-extend'
import type { ScheduledOuting } from '../lib/solo-outing-schedule'
import { CHECK_IN_PENDING_DELAY_MS } from './useCheckInPendingShown'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useLiaisonState } from './useLiaison'

export interface SoloExtendApi {
	// The end a waiting extension leads to: said on screen, the reminders keep the server's end
	// until it has answered, since its Alerte keeps that end until then too.
	extensionPendingUntil: Date | null
	// The server refused the last extension (the Sortie ended, or its end moved meanwhile).
	extensionRefused: boolean
	extend: (durationMinutes: number) => Promise<void>
}

// « Prolonger » a running Sortie, through the outbox.
export function useSoloExtend(
	outing: ScheduledOuting | null,
	operationId: string,
	outbox: FieldOutboxApi,
): SoloExtendApi {
	const outingId = outing?.id ?? null
	const [refusedNow, setRefusedNow] = useState<string | null>(null)
	const pendingUntil = pendingExtensionEnd(outbox.entries, outingId)
	const refusedIds = refusedExtensionIds(outbox.entries, outingId)

	const extend = useCallback(
		async (durationMinutes: number) => {
			if (!outing) return
			setRefusedNow(null)
			for (const id of refusedIds) await outbox.dismiss(id)
			const result = await outbox.submit({
				kind: 'solo-extend',
				id: generateId(),
				operationId,
				soloOutingId: outing.id,
				// Behind a waiting extension, from the end that one gives.
				fromPlannedEndAt: (pendingUntil ?? outing.plannedEndAt).getTime(),
				durationMinutes,
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})
			if (result.kind === 'gave-up') setRefusedNow(outing.id)
		},
		[outing, operationId, outbox, pendingUntil, refusedIds],
	)

	return {
		extensionPendingUntil: pendingUntil,
		extensionRefused: refusedIds.length > 0 || (outingId !== null && refusedNow === outingId),
		extend,
	}
}

// What the screen says of the last extension. A waiting one is said once the Liaison is lost or
// after 3 s, like a waiting Check-in: with coverage it leaves within a second.
export function useExtensionNote(solo: SoloExtendApi): string | null {
	const { t, i18n } = useTranslation()
	const waiting = solo.extensionPendingUntil
	const offline = useLiaisonState(true).status === 'lost'
	const [waited, setWaited] = useState(false)
	const queued = waiting !== null
	useEffect(() => {
		setWaited(false)
		if (!queued) return
		const timer = setTimeout(() => setWaited(true), CHECK_IN_PENDING_DELAY_MS)
		return () => clearTimeout(timer)
	}, [queued])
	if (solo.extensionRefused) return t('field.soloOuting.extendRefused')
	if (waiting && (offline || waited)) {
		return t('field.soloOuting.extendPending', { time: formatClockTime(waiting, i18n.language) })
	}
	return null
}
