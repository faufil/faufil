import type { TemporaryAssetCleanup } from '@faufil/domain'

import { emitAssetDeleted } from './realtime-events'
import { logSystemEvent } from './system-journal'

// The after-commit half of `cleanupOrphanedTemporaryAsset`: a deleted temporary Moyen
// goes into the Journal and is dropped from every client's active list. Never called
// inside the transaction, so a rollback can't leak the event.
export function reportTemporaryAssetCleanup(
	operationId: string,
	actorId: string,
	cleanup: TemporaryAssetCleanup | null,
): void {
	if (cleanup?.action !== 'deleted') return
	logSystemEvent({
		operationId,
		actorId,
		code: 'ASSET_DELETED',
		description: `${cleanup.assetName} supprimé (Moyen temporaire sans historique).`,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: cleanup.assetId,
		targetLabel: cleanup.assetName,
	})
	emitAssetDeleted(operationId, cleanup.assetId)
}
