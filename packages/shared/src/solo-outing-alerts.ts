// The server-side triggers of the Alerte: opening a doubt alert
// (`check_in_missed`, `signal_lost`, `battery_low`, `no_movement`) for a Sortie en solo, and closing one
// when news arrives. Shared by the once-a-minute evaluation (solo-outing-watch.ts) and
// the `soloOuting` procedures (a Check-in closes a missed Check-in, ending closes all).
import { alerts, and, db, eq, gte, inArray, ne } from '@faufil/db'
import { type Alert, type AlertCause, type AlertCloseReason, generateId } from '@faufil/domain'

import { CAUSE_LABELS, assetName, displayName, logAlertEvent } from './alert-journal'
import { lastKnownPosition } from './alert-opening-position'
import { formatPosition } from './alert-position-text'
import { emitAlertChanged } from './realtime-events'

type DoubtCause = Exclude<AlertCause, 'sos'>

interface OutingRef {
	id: string
	operationId: string
	assetId: string
	userId: string | null
}

const CLOSE_REASON_LABELS: Record<AlertCloseReason, string> = {
	lifted: 'levée',
	news_received: 'des nouvelles sont arrivées',
	recharged: 'batterie rechargée',
	outing_ended: 'Sortie en solo terminée',
}

// Opens the Alerte unless one is already active for this Sortie and cause (the partial
// unique index `alerts_one_active_doubt_per_outing_uidx` makes this safe under two passes).
// Returns the new Alerte, or null when one was already there.
export async function openDoubtAlert(
	outing: OutingRef,
	cause: DoubtCause,
	detail: string,
	// The last news the server holds for this cause. An Alerte lifted by hand since then
	// stays lifted: the same silence must not reopen it every minute.
	newsAt: Date,
): Promise<Alert | null> {
	// Cheap path first: the evaluation runs every minute, the Alerte usually exists.
	if ((await activeOutingAlerts(outing.id, [cause])).length > 0) return null
	const [lifted] = await db
		.select({ id: alerts.id })
		.from(alerts)
		.where(
			and(
				eq(alerts.soloOutingId, outing.id),
				eq(alerts.cause, cause),
				eq(alerts.closeReason, 'lifted'),
				gte(alerts.closedAt, newsAt),
			),
		)
		.limit(1)
	if (lifted) return null
	const position = await lastKnownPosition(outing.assetId, outing.userId)
	const [row] = await db
		.insert(alerts)
		.values({
			id: generateId(),
			operationId: outing.operationId,
			assetId: outing.assetId,
			userId: outing.userId,
			cause,
			soloOutingId: outing.id,
			...position,
		})
		.onConflictDoNothing()
		.returning()
	if (!row) return null
	await logAlertEvent(
		row,
		row.userId,
		'ALERT_RAISED',
		`${CAUSE_LABELS[cause]} de ${await displayName(row.userId)} (${await assetName(row.assetId)}) : ${detail} ${formatPosition(row)}.`,
	)
	emitAlertChanged(row)
	return row
}

// Closes the given Alertes on the server's own initiative (`closedBy` stays null). The
// conditional UPDATE is the guard: one closed by hand in between is left alone.
export async function closeAlertsByServer(
	alertRows: readonly Alert[],
	reason: AlertCloseReason,
	now: Date,
): Promise<number> {
	let closed = 0
	for (const alert of alertRows) {
		const [row] = await db
			.update(alerts)
			.set({ state: 'closed', closedAt: now, closeReason: reason })
			.where(and(eq(alerts.id, alert.id), ne(alerts.state, 'closed')))
			.returning()
		if (!row) continue
		closed += 1
		await logAlertEvent(
			row,
			row.userId,
			'ALERT_CLOSED',
			`${CAUSE_LABELS[row.cause]} (${await assetName(row.assetId)}) fermée : ${CLOSE_REASON_LABELS[reason]}.`,
		)
		emitAlertChanged(row)
	}
	return closed
}

// The Sortie's open or acknowledged Alertes of the given causes.
export async function activeOutingAlerts(
	soloOutingId: string,
	causes: readonly DoubtCause[],
): Promise<Alert[]> {
	return db
		.select()
		.from(alerts)
		.where(
			and(
				eq(alerts.soloOutingId, soloOutingId),
				inArray(alerts.cause, [...causes]),
				ne(alerts.state, 'closed'),
			),
		)
}
