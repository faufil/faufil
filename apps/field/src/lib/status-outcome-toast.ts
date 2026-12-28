import type { SubmitOutcome } from '../hooks/useFieldOutbox'
import { genericFailureMessageKey, queuedFeedbackKey } from './poi-outbox-drain'
import type { Toast } from './toast-queue'

// What to tell after a status write went through the outbox: nothing
// when it landed, "sera envoyé" when it waits for the network, a warning when the queue was
// full or the server refused it. Shared by « Moi » and « Plus › Mettre le suivi en pause »,
// which used to say something different for the same write (nothing at all, on « Plus »).
export function statusOutcomeToast(
	outcome: SubmitOutcome,
	t: (key: string) => string,
	idPrefix: string,
): Toast | null {
	const id = `${idPrefix}-${outcome.kind}-${Date.now()}`
	if (outcome.kind === 'queued') {
		return {
			id,
			message: t(queuedFeedbackKey(outcome.accepted)),
			tone: outcome.accepted ? 'success' : 'warning',
		}
	}
	if (outcome.kind === 'gave-up') {
		return { id, message: t(genericFailureMessageKey(outcome.messageKey)), tone: 'warning' }
	}
	return null
}
