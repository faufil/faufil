import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { statusOutcomeToast } from '../lib/status-outcome-toast'
import {
	EMPTY_TOAST_QUEUE,
	type ToastQueueState,
	advanceToastQueue,
	enqueueToast,
} from '../lib/toast-queue'
import type { SubmitOutcome } from './useFieldOutbox'

// « Plus › Mettre le suivi en pause », told the way « Moi » tells the same status
// write. Offline it used to change nothing on screen: the GPS was cut and the write queued,
// but the server still said the Moyen was available.
export function usePauseNowToast(onPauseNow: () => Promise<SubmitOutcome> | null) {
	const { t } = useTranslation()
	const [toasts, setToasts] = useState<ToastQueueState>(EMPTY_TOAST_QUEUE)

	function pauseNow() {
		void onPauseNow()?.then((outcome) => {
			const toast = statusOutcomeToast(outcome, t, 'pause')
			if (toast) setToasts((queue) => enqueueToast(queue, toast))
		})
	}

	return { toasts, dismissToast: () => setToasts(advanceToastQueue), pauseNow }
}
