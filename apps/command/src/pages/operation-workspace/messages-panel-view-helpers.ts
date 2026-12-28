import type { MessageIdentity, ThreadTarget } from './messages-panel-helpers'

// Read receipts ("Lu par") are shown to the roles that can act on them.
export function canShowReadReceipts(identity: MessageIdentity | null): boolean {
	return identity?.role === 'ADMIN' || identity?.role === 'EDITOR'
}

// The in-thread search: a case-insensitive substring match on the message text;
// a blank query leaves the list untouched (no thread open means no messages
// were loaded, so there is nothing to filter either).
export function filterMessagesByText<T extends { text: string }>(
	messages: Array<T> | undefined,
	query: string,
): Array<T> | undefined {
	const needle = query.trim().toLowerCase()
	if (!messages || !needle) return messages
	return messages.filter((message) => message.text.toLowerCase().includes(needle))
}

// "Centrer sur la carte" reuses the single-Asset centering every
// other panel already drives the map with. An Asset thread centers on that
// Asset; an Équipe thread would ideally fit every Moyen of the Équipe, but the
// map exposes no multi-asset fitBounds and stays out of scope
// here, so it centers on the Équipe's first Moyen instead.
export function resolveCenterOnMapAssetId(
	target: ThreadTarget | null,
	assets: ReadonlyArray<{ id: string; teamId: string | null }>,
): string | null {
	if (!target) return null
	if (target.targetType === 'asset' && target.targetAssetId) return target.targetAssetId
	if (target.targetType === 'team' && target.targetTeamId) {
		return assets.find((asset) => asset.teamId === target.targetTeamId)?.id ?? null
	}
	return null
}
