import type { TFunction } from 'i18next'

// The Moi card's second line: « Type · Équipe », the Team's name as is (never
// « Équipe Équipe 1 »), the Type alone without a Team.
export function buildAssignmentSecondLine(params: {
	t: TFunction
	teamName: string | null
	typeLabel: string
}): string {
	const { t, teamName, typeLabel } = params
	return teamName
		? t('field.asset.card.typeAndTeam', { team: teamName, type: typeLabel })
		: typeLabel
}

// « A », « A et B », « A, B et C ».
export function joinNames(t: TFunction, names: readonly string[]): string {
	if (names.length <= 1) return names[0] ?? ''
	return t('field.asset.nameListAnd', {
		head: names.slice(0, -1).join(', '),
		last: names[names.length - 1],
	})
}

// The crew row under the Moyen: « Vous et Joël Grange ». Null when alone on board.
export function buildCrewWithSelfLine(t: TFunction, otherNames: readonly string[]): string | null {
	if (otherNames.length === 0) return null
	return joinNames(t, [t('field.asset.crewSelf'), ...otherNames])
}
