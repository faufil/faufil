import type { OwnSos } from './own-sos'
import type { OutboxEntry } from './poi-outbox'
import { type ActiveAlertView, type SosView, resolveSosView } from './sos-state'

export type { SosView }

// `resolveSosView`, plus the SOS the server last confirmed, kept on the phone
// (own-sos.ts). That record speaks only while `activeAlerts` is undefined (no server answer
// newer than it), and its view says `unconfirmed`: the screen must not pass it off as
// current. A new press still waiting in the outbox stays `queued`.
export function resolveKeptSosView(
	activeAlerts: readonly ActiveAlertView[] | undefined,
	entries: readonly OutboxEntry[],
	operationId: string,
	own: OwnSos | null,
): SosView {
	const view = resolveSosView(activeAlerts, entries, operationId)
	if (activeAlerts || view.kind === 'queued' || own?.operationId !== operationId) return view
	const { alertId, receivedAt, by } = own
	const receipt = { alertId, unconfirmed: true as const, receivedAt, by }
	return own.acknowledged ? { kind: 'acknowledged', ...receipt } : { kind: 'sent', ...receipt }
}

// What the banner adds under the state: the lift that failed, else that the SOS shown was
// read from the phone rather than from the server.
export function sosBannerDetails(
	view: SosView,
	liftFailed: boolean,
): { alertId: string | null; note: 'liftFailed' | 'unconfirmed' | null } {
	const standing = view.kind === 'sent' || view.kind === 'acknowledged' ? view : null
	const note = liftFailed ? 'liftFailed' : standing?.unconfirmed ? 'unconfirmed' : null
	return { alertId: standing?.alertId ?? null, note }
}
