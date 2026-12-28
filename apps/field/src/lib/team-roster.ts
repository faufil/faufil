import type { TFunction } from 'i18next'

import { compareAssets, compareTeams } from './team-roster-order'
import type { RouterOutputs } from './trpc'

type RosterRow = RouterOutputs['assignment']['listMyOrganizationRoster'][number]

export interface CrewMember {
	userId: string
	userName: string
	userImage: string | null
}

export interface AssetGroup {
	assetId: string
	assetName: string
	assetType: string
	// Absent from a server older than this field: the row then draws a default icon.
	assetTypeIcon: RosterRow['assetTypeIcon'] | undefined
	// Nullable override: null = "not customized", resolved per
	// locale via `statusCode`; non-null = verbatim (see resolveAssetStatusLabel).
	statusLabel: string | null
	statusColor: string
	// Null for a custom status (or a default one edited away from its
	// seeded text); `resolveAssetStatusLabel` falls back to `statusLabel`
	// verbatim in that case.
	statusCode: string | null
	crew: CrewMember[]
	// Whether the current user is part of THIS asset's crew: left out of « Sur le terrain ».
	isMine: boolean
	// Whether the Asset has a known position: its row shows it on the Map, or reads
	// « Sans position ». All rows for one Asset carry the same value.
	hasPosition: boolean
}

export interface TeamGroup {
	teamName: string | null
	// Whether the current user has an active assignment in this team: « Votre équipe ».
	isMine: boolean
	assets: AssetGroup[]
}

// "Qui est sur le terrain" — pure grouping pass, unit-testable without rendering.
export function groupByTeamThenAsset(
	rows: RosterRow[],
	currentUserId: string | undefined,
): TeamGroup[] {
	const teams = new Map<
		string,
		{ teamName: string | null; isMine: boolean; assets: Map<string, AssetGroup> }
	>()
	for (const row of rows) {
		const teamKey = row.teamName ?? ''
		let team = teams.get(teamKey)
		if (!team) {
			team = { teamName: row.teamName, isMine: false, assets: new Map() }
			teams.set(teamKey, team)
		}
		if (row.userId === currentUserId) team.isMine = true
		let asset = team.assets.get(row.assetId)
		if (!asset) {
			asset = {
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
			team.assets.set(row.assetId, asset)
		}
		// `userId` is nullable on the wire since account deletion anonymizes
		// assignment history. A roster lists people, so an anonymized row has nobody to
		// show; active assignments name a live User, so this does not fire today.
		if (row.userId !== null) {
			asset.crew.push({ userId: row.userId, userName: row.userName, userImage: row.userImage })
			if (row.userId === currentUserId) asset.isMine = true
		}
	}
	return Array.from(teams.values())
		.map((team) => ({
			teamName: team.teamName,
			isMine: team.isMine,
			assets: Array.from(team.assets.values()).sort(compareAssets),
		}))
		.sort(compareTeams)
}

// « Votre équipe », the Team's own name (never « Équipe Équipe 1 »), or « Sans équipe ».
export function teamHeaderLabel(t: TFunction, team: TeamGroup): string {
	if (team.teamName === null) return t('field.team.noTeam')
	return team.isMine ? t('field.team.myTeam') : team.teamName
}
