import type { CrewMember, TeamGroup } from './team-roster'
import { groupByTeamThenAsset } from './team-roster'
import type { RouterOutputs } from './trpc'

type RosterRow = RouterOutputs['assignment']['listMyOrganizationRoster'][number]

// « Sur le terrain »: everyone but the caller's own Moyen, which the card above
// already shows. A group left with no Moyen goes too. `isMine` still marks the caller's Team.
export function othersOnField(rows: RosterRow[], currentUserId: string | undefined): TeamGroup[] {
	return groupByTeamThenAsset(rows, currentUserId).flatMap((team) => {
		const assets = team.assets.filter((asset) => !asset.isMine)
		return assets.length > 0 ? [{ ...team, assets }] : []
	})
}

// The crew after the status. A Moyen named after its only crew member (spaces and
// case aside) does not repeat that name.
export function crewLine(assetName: string, crew: readonly CrewMember[]): string {
	const [only] = crew
	if (crew.length === 1 && only && sameName(only.userName, assetName)) return ''
	return crew.map((member) => member.userName).join(', ')
}

function sameName(a: string, b: string): boolean {
	const normalize = (name: string) => name.replace(/\s+/g, '').toLocaleLowerCase()
	return normalize(a) === normalize(b)
}
