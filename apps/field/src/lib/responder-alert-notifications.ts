import { type Alert, alertNotificationKey } from '@faufil/domain'

// Which Alertes ring the phone of a Responsable d'alerte, decided from
// the 15-second poll of `alert.listForResponder` without waiting for the push.

// `escalatedAt` arrives as an ISO string (no tRPC transformer, see alert-view.ts `toDate`).
export interface NotifiableAlert extends Pick<Alert, 'id' | 'cause' | 'state' | 'userId'> {
	escalatedAt: Date | string | null
}

// One notification per Alerte, and one more once it escalates (an Alerte escalates once).
// Stable, and the push's `collapseKey`, so the push replaces it.
export function alertNotificationId(alert: Pick<NotifiableAlert, 'id' | 'escalatedAt'>): string {
	return alertNotificationKey(alert.id, Boolean(alert.escalatedAt))
}

// Only an open Alerte rings: nobody has taken it in charge yet. The ones already open on the
// first poll ring too (app launch), once each. Never the caller's own Alerte.
// `toSettle`: the ones this phone rang for, now taken in charge or closed.
export function createAlertNotificationTracker() {
	const notified = new Set<string>()
	const ringing = new Set<string>()
	return {
		toSettle<T extends NotifiableAlert>(alerts: readonly T[]): T[] {
			const settled = alerts.filter((alert) => alert.state !== 'open' && ringing.has(alert.id))
			for (const alert of settled) ringing.delete(alert.id)
			return settled
		},
		toNotify<T extends NotifiableAlert>(alerts: readonly T[], selfUserId: string | undefined): T[] {
			const fresh: T[] = []
			for (const alert of alerts) {
				if (alert.state !== 'open') continue
				if (selfUserId !== undefined && alert.userId === selfUserId) continue
				const id = alertNotificationId(alert)
				if (notified.has(id)) continue
				notified.add(id)
				ringing.add(alert.id)
				fresh.push(alert)
			}
			return fresh
		},
	}
}
