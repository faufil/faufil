import { classifySendFailure } from './poi-outbox-drain'

// Shared by every screen that fires a plain react-query mutation outside the
// POI outbox (PendingInvitationsSection, ChangeAssetSheet): say so before acting when
// the Liaison is already known lost (no doomed `mutate` call, no `isPending` that would
// never settle — react-query's default `networkMode: 'online'` pauses a mutation fired
// with no transport instead of failing it, the exact freeze already found
// and fixed elsewhere in this app), otherwise fire and let `onError` cover a refusal
// that only surfaces once the request is actually sent.
//
// `classifySendFailure` (built for the POI outbox's retry/give-up decision) is reused
// here purely as a pure error classifier, not its queueing: a mutation only ever
// reaches `onError` once actually sent (the Liaison check below already turned away the
// common offline case before calling `mutate` at all), so `retry` here means the rarer
// case of the Liaison optimistically reporting "établie" while the request still failed
// to land — which reads the same to the person acting as "no Liaison" would have
// upfront, so both collapse to the same `offline` key. Kept to exactly two keys per
// caller (no sub-classification of the server refusal itself, unlike the POI outbox's
// own four-way split): the acceptance criteria only ask that a refusal read
// differently from an absent Liaison, not which refusal it was.
export interface MutationFeedbackKeys {
	offline: string
	failed: string
}

export function runLiaisonGatedAction(
	offline: boolean,
	keys: MutationFeedbackKeys,
	setFeedbackKey: (key: string | null) => void,
	invoke: (onError: (error: unknown) => void) => void,
): void {
	setFeedbackKey(null)
	if (offline) {
		setFeedbackKey(keys.offline)
		return
	}
	invoke((error) => {
		const verdict = classifySendFailure(error)
		setFeedbackKey(verdict.kind === 'retry' ? keys.offline : keys.failed)
	})
}
