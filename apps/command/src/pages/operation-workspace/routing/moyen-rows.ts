// The Moyens of step 1 of « Nouveau routage », as pure
// functions: which ones can be picked, and why the others can't.
import type { AssetStatusCode, AssetTypeProfile } from '@faufil/domain'

import type { TourInput } from './distribution-selection'

export interface MoyenInput {
	id: string
	name: string
	profile: AssetTypeProfile | undefined
	teamId: string | null
	statusId: string
	statusCode: AssetStatusCode | null
	statusLabel: string
}

export interface MoyenRow extends MoyenInput {
	// En Pause, Hors service or without a known position: shown greyed, never part of a
	// Répartition.
	blocked: boolean
	// Available by status, but no position to start a Tournée from.
	noPosition: boolean
	tourSize: number
	// The Tournée is the active Dépêche alone.
	enRouteOnly: boolean
}

// `located`: the Moyens with a known position, or null while positions are loading or
// failed to load, when no Moyen is greyed for that reason.
export function moyenRows(
	moyens: MoyenInput[],
	tours: TourInput[],
	located: ReadonlySet<string> | null = null,
): MoyenRow[] {
	const tourOf = new Map(tours.map((tour) => [tour.assetId, tour]))
	return moyens.map((moyen) => {
		const tour = tourOf.get(moyen.id)
		const stops = tour?.stops.length ?? 0
		const paused = moyen.statusCode === 'unavailable' || moyen.statusCode === 'out_of_service'
		const noPosition = !paused && located !== null && !located.has(moyen.id)
		return {
			...moyen,
			blocked: paused || noPosition,
			noPosition,
			tourSize: stops + (tour?.head ? 1 : 0),
			enRouteOnly: !!tour?.head && stops === 0,
		}
	})
}

// Say what to do when nothing can be proposed for want of positions: no shown Moyen is
// retained, and either none is available or the ticked one has no position (« Ajouter des
// POI à cette Tournée »).
export function needsPositionHint(shown: MoyenRow[], selected: ReadonlySet<string>): boolean {
	if (shown.some((row) => !row.blocked && selected.has(row.id))) return false
	const missing = shown.filter((row) => row.noPosition)
	return (
		missing.some((row) => selected.has(row.id)) ||
		(missing.length > 0 && shown.every((row) => row.blocked))
	)
}
