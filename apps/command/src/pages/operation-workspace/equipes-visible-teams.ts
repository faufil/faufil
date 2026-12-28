// A Team with no retained Moyen disappears while a filter is on.
export function visibleTeamsOf<T extends { id: string }>(
	teams: T[],
	assetsByTeam: Map<string, unknown>,
	filterActive: boolean,
): T[] {
	return filterActive ? teams.filter((team) => assetsByTeam.has(team.id)) : teams
}
