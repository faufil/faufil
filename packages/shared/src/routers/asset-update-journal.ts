import { assetStatusDefinitions, type assets, db, eq } from '@faufil/db'

import { assetStatusJournalLabel } from '../asset-status-journal-label'
import { logSystemEvent } from '../system-journal'
import { applyStatusToTour } from '../tour-gestures'

type AssetRow = typeof assets.$inferSelect

// The Journal lines of `asset.update`, out of the mutation to keep its
// cognitive complexity under the size guard's ceiling.
//
// A Team move and a PC-imposed Status change are each their own notifiable
// event (ASSET_TEAM_CHANGED / ASSET_STATUS_CHANGED → the Moyen's crew),
// distinct from a generic field edit. Emitted only when the field actually changed;
// the generic ASSET_UPDATED is suppressed when the only changes were these specific
// ones (so one action isn't double-logged), but still fires when other fields changed.
// ASSET_STATUS_CHANGED here mirrors the self-service `setMyStatus` event, so a status
// imposed from the PC reaches the crew on the same resolver.
export async function logAssetUpdate(
	existing: AssetRow,
	row: AssetRow,
	changes: Record<string, unknown>,
	actorId: string,
) {
	const target = {
		operationId: row.operationId,
		actorId,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: row.id,
		targetLabel: row.name,
	} as const
	const teamChanged = 'teamId' in changes && existing.teamId !== row.teamId
	const statusChanged = 'statusId' in changes && existing.statusId !== row.statusId
	const otherFieldsChanged = Object.keys(changes).some(
		(key) => key !== 'teamId' && key !== 'statusId',
	)
	if (teamChanged) {
		logSystemEvent({
			...target,
			code: 'ASSET_TEAM_CHANGED',
			description: `${row.name} — changement d'équipe.`,
		})
	}
	if (statusChanged) {
		const [status] = await db
			.select()
			.from(assetStatusDefinitions)
			.where(eq(assetStatusDefinitions.id, row.statusId))
		logSystemEvent({
			...target,
			code: 'ASSET_STATUS_CHANGED',
			// An uncustomized status gets its French name, never its code.
			description: `${row.name} → ${assetStatusJournalLabel(status)}.`,
			newStatusCode: status?.code ?? undefined,
		})
		await applyStatusToTour(row.id, actorId)
	}
	if (otherFieldsChanged || (!teamChanged && !statusChanged)) {
		logSystemEvent({ ...target, code: 'ASSET_UPDATED', description: `${row.name} modifié.` })
	}
}
