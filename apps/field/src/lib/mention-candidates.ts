import type { MentionCandidate } from '@faufil/domain'

// The Moyens `@` offers: those the phone already keeps, crewed (the roster) or on the map
// (the positions), so the list works without network. A Moyen in Pause is listed too:
// a mention carries no position.

export interface FieldMentionCandidate extends MentionCandidate {
	icon: string
	color: string | null // The Status colour, known only for a Moyen on the map
}

interface Input {
	// `assignment.listMyOrganizationRoster`: one row per crew member.
	roster: ReadonlyArray<{
		assetId: string
		assetName: string
		assetTypeIcon: string
		teamName: string | null
	}>
	// `position.listMyOrganizationCurrentAssets`.
	positions: ReadonlyArray<{
		assetId: string
		assetName: string
		icon: string
		color: string
		teamName?: string | null // Absent from a copy cached by an older version
	}>
}

export function mentionCandidates({ roster, positions }: Input): FieldMentionCandidate[] {
	const byId = new Map<string, FieldMentionCandidate>()
	for (const row of roster) {
		byId.set(row.assetId, {
			id: row.assetId,
			name: row.assetName,
			teamName: row.teamName,
			icon: row.assetTypeIcon,
			color: null,
		})
	}
	for (const row of positions) {
		const crewed = byId.get(row.assetId)
		byId.set(row.assetId, {
			id: row.assetId,
			name: row.assetName,
			teamName: crewed?.teamName ?? row.teamName ?? null,
			icon: row.icon,
			color: row.color,
		})
	}
	return [...byId.values()]
}
