import type { ThreadTarget } from './messages-panel-helpers'

// A fil another tab asks the Messages panel to open. `focusMessageId`: the
// Fichiers tab's « Voir le message » also scrolls the conversation to that Message.
export type PendingThread = ThreadTarget & { focusMessageId?: string }

export function toThreadTarget(pending: PendingThread): ThreadTarget {
	return {
		targetType: pending.targetType,
		targetOrganizationId: pending.targetOrganizationId,
		targetTeamId: pending.targetTeamId,
		targetAssetId: pending.targetAssetId,
	}
}
