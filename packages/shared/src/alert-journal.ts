// Every Alerte state change is a `system` Journal entry (hence the source of
// the Notifications), targeted on the Moyen. Shared by the `alert` router and the
// escalation loop. Server-written descriptions are hardcoded French, same precedent as
// assignment.ts/zone.ts.
import { assets, db, eq, users } from '@faufil/db'
import type { Alert } from '@faufil/domain'

import { ALERT_RAISED_LEVEL_BY_CAUSE } from './alert-log-levels'
import { logSystemEvent } from './system-journal'

export async function displayName(userId: string | null): Promise<string> {
	if (!userId) return 'Un équipier'
	const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
	return user?.name ?? 'Un équipier'
}

export async function assetName(assetId: string): Promise<string> {
	const [asset] = await db.select({ name: assets.name }).from(assets).where(eq(assets.id, assetId))
	return asset?.name ?? ''
}

export type AlertEventCode =
	| 'ALERT_RAISED'
	| 'ALERT_ACKNOWLEDGED'
	| 'ALERT_ESCALATED'
	| 'ALERT_CLOSED'
	| 'ALERT_SMS_RECEIVED'

// `actorId` is null only when the Alerte's own person is gone (account deleted): the
// entry is then written without an author and, having none to join, pushes nothing.
export async function logAlertEvent(
	alert: Alert,
	actorId: string | null,
	code: AlertEventCode,
	description: string,
	relayedRecordId?: string, // Written from a deposited record
): Promise<void> {
	await logSystemEvent({
		operationId: alert.operationId,
		actorId,
		code,
		description,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: alert.assetId,
		targetLabel: await assetName(alert.assetId),
		alertId: alert.id,
		alertCause: alert.cause,
		relayedRecordId,
		...(code === 'ALERT_RAISED' ? { level: ALERT_RAISED_LEVEL_BY_CAUSE[alert.cause] } : {}),
	})
}

export const CAUSE_LABELS: Record<Alert['cause'], string> = {
	sos: 'SOS',
	check_in_missed: 'Check-in manqué',
	signal_lost: 'Perte de signal',
	battery_low: 'Batterie faible',
	no_movement: 'Immobilité',
}
