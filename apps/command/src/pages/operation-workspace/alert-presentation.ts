import type { AlertCause } from '@faufil/domain'

import type { RouterOutputs } from '@/lib/trpc'

// Dates travel as ISO strings over tRPC (no transformer), hence the row types here
// rather than the domain's own `Alert` / `SoloOuting`.
export type AlertRow = RouterOutputs['alert']['listForOperation'][number]
export type SoloOutingRow = RouterOutputs['soloOuting']['listActive'][number]

const time = (iso: string | null): number => (iso ? Date.parse(iso) : 0)

// The three registers the operator must tell apart at a glance:
// a SOS is distress, a missed Check-in or lost signal is doubt, a low battery is only
// information. Colours come from the app's own tokens (destructive / warning / muted).
export type AlertSeverity = 'distress' | 'doubt' | 'info'

export function alertSeverity(cause: AlertCause): AlertSeverity {
	if (cause === 'sos') return 'distress'
	if (cause === 'battery_low') return 'info'
	return 'doubt'
}

const SEVERITY_RANK: Record<AlertSeverity, number> = { distress: 0, doubt: 1, info: 2 }

// Active Alertes (open or acknowledged) go on top, a still-open one before one already
// taken in charge, distress before doubt before information, then the oldest first.
// Closed Alertes stay consultable, most recently closed first.
export function splitAlerts(alerts: readonly AlertRow[]): { active: AlertRow[]; past: AlertRow[] } {
	const active = alerts
		.filter((alert) => alert.state !== 'closed')
		.sort(
			(a, b) =>
				Number(a.state === 'acknowledged') - Number(b.state === 'acknowledged') ||
				SEVERITY_RANK[alertSeverity(a.cause)] - SEVERITY_RANK[alertSeverity(b.cause)] ||
				time(a.openedAt) - time(b.openedAt),
		)
	const past = alerts
		.filter((alert) => alert.state === 'closed')
		.sort((a, b) => time(b.closedAt) - time(a.closedAt))
	return { active, past }
}
