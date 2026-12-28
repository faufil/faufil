import { type ManualPlacement, describeManualPlacement } from './manual-placement-text'
import { logSystemEvent } from './system-journal'

// A Moyen placed by hand is signed in the Journal; By who confirmed it.
export function logManualPlacement(
	actorId: string,
	operationId: string,
	asset: { id: string; name: string },
	placement: ManualPlacement,
): void {
	logSystemEvent({
		operationId,
		actorId,
		code: 'ASSET_POSITION_SET',
		description: describeManualPlacement(asset.name, placement),
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: asset.id,
		targetLabel: asset.name,
	})
}
