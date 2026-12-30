import type { AssetGroup, TeamGroup } from './team-roster'
import { groupByTeamThenAsset } from './team-roster'
import { compareAssets, compareTeams } from './team-roster-order'
import type { RouterOutputs } from './trpc'

type RosterRow = RouterOutputs['assignment']['listMyOrganizationRoster'][number]
export type UncrewedAsset = RouterOutputs['assignment']['listMyOrganizationUncrewedAssets'][number]

// « Sur le terrain »: every Moyen, crewed or not, but the caller's own, which the card above
// shows. A group left with no Moyen goes too. `isMine` still marks the caller's Team.
export function othersOnField(
	rows: RosterRow[],
	currentUserId: string | undefined,
	uncrewed: readonly UncrewedAsset[] = [],
): TeamGroup[] {
	const teams = withUncrewedAssets(groupByTeamThenAsset(rows, currentUserId), uncrewed)
	return teams.flatMap((team) => {
		const assets = team.assets.filter((asset) => !asset.isMine)
		return assets.length > 0 ? [{ ...team, assets }] : []
	})
}

// The Moyens nobody is on join their Team's group (or « Sans équipe »), crew empty, in the
// same order as the others. The two lists are fetched apart, so one a fresher roster
// already shows crewed is not added twice.
export function withUncrewedAssets(
	teams: readonly TeamGroup[],
	uncrewed: readonly UncrewedAsset[],
): TeamGroup[] {
	const known = new Set(teams.flatMap((team) => team.assets.map((asset) => asset.assetId)))
	const byTeam = new Map(
		teams.map((team) => [team.teamName ?? '', { ...team, assets: [...team.assets] }]),
	)
	for (const row of uncrewed) {
		if (known.has(row.assetId)) continue
		const key = row.teamName ?? ''
		const team = byTeam.get(key) ?? { teamName: row.teamName, isMine: false, assets: [] }
		team.assets.push(uncrewedGroup(row))
		byTeam.set(key, team)
	}
	return Array.from(byTeam.values())
		.map((team) => ({ ...team, assets: team.assets.sort(compareAssets) }))
		.sort(compareTeams)
}

function uncrewedGroup(row: UncrewedAsset): AssetGroup {
	return {
		assetId: row.assetId,
		assetName: row.assetName,
		assetType: row.assetTypeName,
		assetTypeIcon: row.assetTypeIcon,
		statusLabel: row.statusLabel,
		statusColor: row.statusColor,
		statusCode: row.statusCode,
		crew: [],
		isMine: false,
		hasPosition: row.hasPosition,
	}
}
