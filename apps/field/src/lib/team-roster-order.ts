import type { AssetGroup, TeamGroup } from './team-roster'

// The server's row order changes between responses, so the roster sets its
// own: the caller's named Team first, then the other Teams by name, then the Assets
// without a Team. Within a group, the caller's Asset first, then the others by name.
export function compareTeams(a: TeamGroup, b: TeamGroup): number {
	if (a.teamName === null || b.teamName === null) {
		return (a.teamName === null ? 1 : 0) - (b.teamName === null ? 1 : 0)
	}
	if (a.isMine !== b.isMine) return a.isMine ? -1 : 1
	return compareNames(a.teamName, b.teamName)
}

export function compareAssets(a: AssetGroup, b: AssetGroup): number {
	if (a.isMine !== b.isMine) return a.isMine ? -1 : 1
	return compareNames(a.assetName, b.assetName) || a.assetId.localeCompare(b.assetId)
}

function compareNames(a: string, b: string): number {
	return a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' })
}
