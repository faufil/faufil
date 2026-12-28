// The three deadlines the once-a-minute evaluation checks for each
// Sortie en solo besides immobility (solo-outing-motion.ts), one function per cause.
// Split out of solo-outing-watch.ts to keep each under the complexity limit.
import { and, db, desc, eq, gte, isNotNull, positions, type soloOutings } from '@faufil/db'
import { BATTERY_RECHARGE_MARGIN_POINTS } from '@faufil/domain'

import { activeOutingAlerts, closeAlertsByServer, openDoubtAlert } from './solo-outing-alerts'

const MINUTE_MS = 60_000

type Outing = typeof soloOutings.$inferSelect

export interface SoloOutingEvaluation {
	opened: number
	closed: number
}

function latest(...dates: Array<Date | null>): Date {
	return new Date(Math.max(...dates.map((date) => date?.getTime() ?? 0)))
}

// 1. A missed Check-in. The planned end is a deadline like the others (it caps
// `nextCheckInDueAt`); an announced absence of network pushes it back. Also shown.
export const checkInDueAt = (o: Outing) => latest(o.nextCheckInDueAt, o.noNetworkUntil)
export async function evaluateMissedCheckIn(outing: Outing, now: Date): Promise<boolean> {
	const due = checkInDueAt(outing)
	const graceEnd = due.getTime() + outing.graceMinutes * MINUTE_MS
	if (now.getTime() < graceEnd) return false
	const minutes = Math.max(0, Math.round((now.getTime() - due.getTime()) / MINUTE_MS))
	const raised = await openDoubtAlert(
		outing,
		'check_in_missed',
		`aucun Check-in depuis l'échéance, il y a ${minutes} min.`,
		outing.lastCheckInAt ?? outing.startedAt,
	)
	return raised !== null
}

// 2. A lost signal, suspended during a Pause (the Pause cuts the positions,
// so their absence says nothing) and during an announced absence of network. Any news (a
// position, a Check-in, the end of the announced absence) restarts the clock.
export async function evaluateSignalLost(
	{
		outing,
		statusCode,
		lastCapturedAt,
	}: { outing: Outing; statusCode: string | null; lastCapturedAt: Date | null },
	now: Date,
	result: SoloOutingEvaluation,
): Promise<void> {
	const announcedAbsence = outing.noNetworkUntil !== null && outing.noNetworkUntil > now
	if (statusCode === 'unavailable' || announcedAbsence) return
	const reference = latest(
		lastCapturedAt,
		outing.startedAt,
		outing.noNetworkUntil,
		outing.lastCheckInAt,
	)
	const silentMs = now.getTime() - reference.getTime()
	if (silentMs >= outing.signalLostMinutes * MINUTE_MS) {
		const raised = await openDoubtAlert(
			outing,
			'signal_lost',
			`aucune position depuis ${Math.round(silentMs / MINUTE_MS)} min.`,
			reference,
		)
		if (raised) result.opened += 1
		return
	}
	const open = await activeOutingAlerts(outing.id, ['signal_lost'])
	result.closed += await closeAlertsByServer(open, 'news_received', now)
}

// 3. A low battery: once when the latest reading drops under the threshold, re-armed
// when a reading climbs back over it by a margin.
export async function evaluateBattery(
	outing: Outing,
	batteryThreshold: number,
	now: Date,
	result: SoloOutingEvaluation,
): Promise<void> {
	const [reading] = await db
		.select({ batteryLevel: positions.batteryLevel })
		.from(positions)
		.where(
			and(
				eq(positions.assetId, outing.assetId),
				isNotNull(positions.batteryLevel),
				// Only readings of this Sortie: an older one says nothing about it.
				gte(positions.capturedAt, outing.startedAt),
			),
		)
		.orderBy(desc(positions.capturedAt))
		.limit(1)
	const level = reading?.batteryLevel ?? null
	if (level === null) return
	if (level < batteryThreshold) {
		// An Alerte lifted by hand stays lifted for this Sortie.
		const raised = await openDoubtAlert(
			outing,
			'battery_low',
			`batterie à ${level} %.`,
			outing.startedAt,
		)
		if (raised) result.opened += 1
	} else if (level > batteryThreshold + BATTERY_RECHARGE_MARGIN_POINTS) {
		const open = await activeOutingAlerts(outing.id, ['battery_low'])
		result.closed += await closeAlertsByServer(open, 'recharged', now)
	}
}
