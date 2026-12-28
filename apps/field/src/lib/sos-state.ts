import type { OutboxEntry } from './poi-outbox'

// What the phone says about the crew member's own SOS. Pure: it reads the
// last `field.missionContext` alerts and the outbox, nothing else, so the one rule that
// matters here is provable without a device: the screen never claims a SOS has left while
// it is still waiting in the queue ("SOS en attente de réseau").

export interface ActiveAlertView {
	id: string
	cause: string
	state: string
}

export type SosView =
	| { kind: 'none' }
	// Pressed, not delivered: the outbox still holds it.
	| { kind: 'queued' }
	// The outbox gave up (the server refused it for a reason no retry fixes).
	| { kind: 'refused'; entryId: string }
	// The server holds it, nobody has taken it yet.
	| { kind: 'sent'; alertId: string; unconfirmed?: true } // sos-kept-view.ts
	// A Responsable pressed « Je m'en occupe ».
	| { kind: 'acknowledged'; alertId: string; unconfirmed?: true } // sos-kept-view.ts

export function resolveSosView(
	activeAlerts: readonly ActiveAlertView[] | undefined,
	entries: readonly OutboxEntry[],
	operationId: string,
): SosView {
	// The server's word wins over a leftover queue entry: a queued resend of a SOS that is
	// already open is a no-op for it (idempotent per Moyen).
	const alert = activeAlerts?.find((candidate) => candidate.cause === 'sos')
	if (alert) {
		return alert.state === 'acknowledged'
			? { kind: 'acknowledged', alertId: alert.id }
			: { kind: 'sent', alertId: alert.id }
	}
	const own = entries.filter(
		(entry) => entry.kind === 'sos-raise' && entry.operationId === operationId,
	)
	if (own.some((entry) => entry.status !== 'failed')) return { kind: 'queued' }
	const failed = own.find((entry) => entry.status === 'failed')
	if (failed) return { kind: 'refused', entryId: failed.id }
	return { kind: 'none' }
}
