import { type AssetStatusCode, generateId } from '@faufil/domain'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { statusOutcomeToast } from '../lib/status-outcome-toast'
import {
	EMPTY_TOAST_QUEUE,
	type ToastQueueState,
	advanceToastQueue,
	enqueueToast,
} from '../lib/toast-queue'
import type { FieldOutboxApi } from './useFieldOutbox'

interface Params {
	operationId: string
	statuses: ReadonlyArray<{ id: string; code: AssetStatusCode | null }> | undefined
	outbox: FieldOutboxApi
	onPauseNow: () => void
}

export type StatusChangeOutcome = 'sent' | 'queued' | 'queued-full' | 'gave-up'

// The « Moi » tab's status changes, out of AssetScreen: the outbox submit, the
// local Pause cut and the toasts that confirm what happened.
export function useAssetStatusChange({ operationId, statuses, outbox, onPauseNow }: Params) {
	const { t } = useTranslation()
	// Status changes go through the shared outbox, not a plain
	// `useMutation`. That mutation's own `isPending` was the trap this flag replaces:
	// offline, react-query's default `networkMode: 'online'` leaves a direct `mutate()`
	// call paused forever without ever calling back, so `disabled={setMyStatus.isPending}`
	// disabled the status commands **permanently** the moment someone touched their status
	// with no coverage. `outbox.submit` never blocks on the network (see its own comment)
	// — this flag only covers the brief local decision it makes, never a stuck request.
	const [statusSubmitting, setStatusSubmitting] = useState(false)
	const [toasts, setToasts] = useState<ToastQueueState>(EMPTY_TOAST_QUEUE)

	// `'queued-full'` is told apart from an ordinary `'queued'`: a refusal must not
	// be told to the crew as "will take effect later" the way a genuine queued write is.
	async function submitStatusChange(statusId: string, pause: boolean) {
		setStatusSubmitting(true)
		try {
			const outcome = await outbox.submit({
				id: generateId(),
				kind: 'asset-set-status',
				operationId,
				statusId,
				pause, // Dropped once an SOS made after it lands
				createdAt: Date.now(),
				status: 'pending',
				attempts: 0,
			})
			// `accepted: false` means the outbox refused this one at the door
			// (full, `MAX_OUTBOX_ENTRIES`): nothing was queued, so this must not read as
			// the ordinary "queued for send" success toast — same distinction drawn
			// for messages. The rule is shared with « Plus › Mettre le suivi en pause ».
			const toast = statusOutcomeToast(outcome, t, `status-${statusId}`)
			if (toast) setToasts((queue) => enqueueToast(queue, toast))
			if (outcome.kind === 'queued') return outcome.accepted ? 'queued' : 'queued-full'
			return outcome.kind
		} finally {
			setStatusSubmitting(false)
		}
	}

	// The one door every status change goes through, whichever UI
	// element picked it (the hero card's quick actions, the Pause banner's "Reprendre",
	// or the drawer's full list, `unavailable` included). A Pause cuts locally, right
	// away, in addition to the queued write: the whole point of a Pause is that it does not wait.
	function submitStatusById(statusId: string): Promise<StatusChangeOutcome> {
		const pause = statuses?.find((status) => status.id === statusId)?.code === 'unavailable'
		if (pause) onPauseNow()
		return submitStatusChange(statusId, pause)
	}

	function setStatusByCode(code: AssetStatusCode) {
		const target = statuses?.find((status) => status.code === code)
		if (target) void submitStatusById(target.id)
	}

	return {
		statusSubmitting,
		submitStatusById,
		setStatusByCode,
		toasts,
		dismissToast: () => setToasts(advanceToastQueue),
	}
}
