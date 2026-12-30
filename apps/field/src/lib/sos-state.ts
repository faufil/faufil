import type { OutboxEntry } from './poi-outbox'
import { type AlertReceiptFields, type SosReceipt, receiptOf } from './sos-receipt'

// What the phone says about the crew member's own SOS. Pure: it reads the
// last `field.missionContext` alerts and the outbox, nothing else, so the one rule that
// matters here is provable without a device: the screen never claims a SOS has left while
// it is still waiting in the queue ("SOS en attente de réseau").

export interface ActiveAlertView extends AlertReceiptFields {
	id: string
	cause: string
	state: string
}

export type SosView =
	| { kind: 'none' }
	// Pressed, not delivered: the outbox still holds it. `attempts` counts its tries so far.
	| { kind: 'queued'; attempts?: number }
	// The outbox gave up (the server refused it for a reason no retry fixes).
	| { kind: 'refused'; entryId: string }
	// The server holds it, nobody has taken it yet.
	| ({ kind: 'sent'; alertId: string; unconfirmed?: true } & SosReceipt) // sos-kept-view.ts
	// A Responsable pressed « Je m'en occupe ».
	| ({ kind: 'acknowledged'; alertId: string; unconfirmed?: true } & SosReceipt)

export function resolveSosView(
	activeAlerts: readonly ActiveAlertView[] | undefined,
	entries: readonly OutboxEntry[],
	operationId: string,
): SosView {
	// The server's word wins over a leftover queue entry (a resend of an open SOS is a no-op).
	const alert = activeAlerts?.find((candidate) => candidate.cause === 'sos')
	if (alert) {
		const kind = alert.state === 'acknowledged' ? 'acknowledged' : 'sent'
		return { kind, alertId: alert.id, ...receiptOf(alert) }
	}
	const own = entries.filter(
		(entry) => entry.kind === 'sos-raise' && entry.operationId === operationId,
	)
	const tries = own.filter((entry) => entry.status !== 'failed').map((entry) => entry.attempts)
	if (tries.length > 0) return { kind: 'queued', attempts: Math.max(...tries) }
	const failed = own.find((entry) => entry.status === 'failed')
	if (failed) return { kind: 'refused', entryId: failed.id }
	return { kind: 'none' }
}
