// A status carried by a deposited record. The same rules as `asset.setMyStatus`, at
// the record's time: the author was on the Moyen then (the deposit checked it), and the status
// is one of the Operation's. A status older than the Moyen's current one enters the Journal
// and changes nothing.
import { and, assets, db, desc, eq, inArray, logEntries } from '@faufil/db'

import type { StatusDefinition } from './asset-sheet/status'
import { assetStatusJournalLabel } from './asset-status-journal-label'
import { updateReturning } from './db-helpers'
import { emitAssetUpdated } from './realtime-events'
import type { RelayedRecord } from './relayed-record'
import { entryTime } from './routers/log-entry'
import { writeSystemEvent } from './system-journal'
import { applyStatusToTour } from './tour-gestures'

const MINUTE_MS = 60_000

/** When the Moyen's current status was set, from the Journal. Null if never since its creation. */
async function currentStatusSince(assetId: string): Promise<Date | null> {
	const [row] = await db
		.select({ at: entryTime.mapWith(logEntries.createdAt) })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.targetType, 'asset'),
				eq(logEntries.targetId, assetId),
				inArray(logEntries.code, ['ASSET_STATUS_CHANGED', 'ASSET_CREATED']),
			),
		)
		.orderBy(desc(entryTime))
		.limit(1)
	return row?.at ?? null
}

export async function writeRelayedStatus(
	relayed: RelayedRecord,
	status: StatusDefinition,
	recordId: string,
	via: string,
): Promise<'current' | 'history'> {
	const { record, asset, author } = relayed
	const since = await currentStatusSince(asset.id)
	const label = assetStatusJournalLabel(status)
	const entry = {
		operationId: relayed.operationId,
		actorId: author.id,
		visibility: 'OPERATION' as const,
		targetType: 'asset' as const,
		targetId: asset.id,
		targetLabel: asset.name,
		occurredAt: record.at,
		relayedRecordId: recordId,
	}
	// The record keeps the minute: older only when its whole minute is before the current status.
	if (since && record.at.getTime() + MINUTE_MS <= since.getTime()) {
		await writeSystemEvent({
			...entry,
			code: 'ASSET_STATUS_RECEIVED_LATE',
			description: `${asset.name} : statut « ${label} » ${via}, plus ancien que le statut actuel.`,
		})
		return 'history'
	}
	const row = await updateReturning(
		db.update(assets).set({ statusId: status.id }).where(eq(assets.id, asset.id)).returning(),
	)
	// Awaited, unlike `setMyStatus`: the next record of the same deposit compares against it.
	await writeSystemEvent({
		...entry,
		code: 'ASSET_STATUS_CHANGED',
		description: `${asset.name} → ${label} (${via}).`,
		newStatusCode: status.code ?? undefined,
	})
	await applyStatusToTour(row.id, author.id)
	emitAssetUpdated(row)
	return 'current'
}
