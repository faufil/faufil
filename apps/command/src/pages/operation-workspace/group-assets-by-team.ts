export const NO_TEAM = 'none'

export interface AssetGroup<Team, Asset> {
	key: string
	team: Team | null
	assets: Asset[]
}

// One group per Team (kept even when empty), then the no-Team group when it has Moyens.
// A Moyen whose `teamId` matches no known Team (its Team was just deleted and the
// cached list still carries the old id) lands in the no-Team group, never nowhere.
export function groupAssetsByTeam<
	Team extends { id: string },
	Asset extends { teamId: string | null },
>(teams: readonly Team[], assets: readonly Asset[]): AssetGroup<Team, Asset>[] {
	const teamIds = new Set(teams.map((team) => team.id))
	const groups: AssetGroup<Team, Asset>[] = teams.map((team) => ({
		key: team.id,
		team,
		assets: assets.filter((asset) => asset.teamId === team.id),
	}))
	const withoutTeam = assets.filter((asset) => !asset.teamId || !teamIds.has(asset.teamId))
	if (withoutTeam.length > 0) groups.push({ key: NO_TEAM, team: null, assets: withoutTeam })
	return groups
}
