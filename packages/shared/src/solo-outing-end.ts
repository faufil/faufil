// Ending a Sortie en solo, by its crew member, the PC or the
// closure of its Operation, and the Journal line each step writes.
import { and, assets, db, eq, isNull, soloOutings } from '@faufil/db'
import type { LogEntryEventCode, SoloOuting } from '@faufil/domain'

import { displayName } from './alert-journal'
import { activeOutingAlerts, closeAlertsByServer } from './solo-outing-alerts'
import { logSystemEvent } from './system-journal'

export async function assetLabel(assetId: string): Promise<string> {
	const [asset] = await db.select({ name: assets.name }).from(assets).where(eq(assets.id, assetId))
	return asset?.name ?? ''
}

export async function logOutingEvent(
	outing: SoloOuting,
	actorId: string | null,
	code: LogEntryEventCode,
	description: string,
): Promise<void> {
	await logSystemEvent({
		operationId: outing.operationId,
		actorId,
		code,
		description,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: outing.assetId,
		targetLabel: await assetLabel(outing.assetId),
	})
}

// The doubt is over, and so is the low-battery watch tied to this Sortie. A SOS stays open.
export async function closeEndedOutingAlerts(outing: SoloOuting, now: Date): Promise<void> {
	await closeAlertsByServer(
		await activeOutingAlerts(outing.id, [
			'check_in_missed',
			'signal_lost',
			'no_movement',
			'battery_low',
		]),
		'outing_ended',
		now,
	)
}

// The Operation is closed, by hand (`actorId`) or at its planned end (null): the watch loop
// no longer looks at it, so a Sortie left running would let the person believe they are
// still followed. Ended for good: reopening the Operation does not restart it.
export async function endSoloOutingsOfOperation(
	operationId: string,
	actorId: string | null,
	now: Date = new Date(),
): Promise<number> {
	const ended = await db
		.update(soloOutings)
		.set({ endedAt: now, endedBy: actorId })
		.where(and(eq(soloOutings.operationId, operationId), isNull(soloOutings.endedAt)))
		.returning()
	for (const outing of ended) {
		await closeEndedOutingAlerts(outing, now)
		await logOutingEvent(
			outing,
			actorId,
			'SOLO_OUTING_ENDED',
			`Sortie en solo de ${await displayName(outing.userId)} (${await assetLabel(outing.assetId)}) terminée : l'Opération est clôturée.`,
		)
	}
	return ended.length
}
