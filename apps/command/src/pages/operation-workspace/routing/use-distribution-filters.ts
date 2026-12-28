import { useState } from 'react'

import {
	type PoiChoice,
	type PoiStateFilter,
	filterMoyens,
	filterPois,
} from './distribution-selection'
import type { MoyenRow } from './moyen-rows'

// The filters of step 1 live in the dialog: what is sent is what is ticked AND shown.
export function useDistributionFilters() {
	const [profile, setProfile] = useState('')
	const [teamId, setTeamId] = useState('')
	const [statusId, setStatusId] = useState('')
	const [query, setQuery] = useState('')
	const [state, setState] = useState<PoiStateFilter>('free')
	const [typeIds, setTypeIds] = useState<Set<string>>(new Set())
	const [dangerousOnly, setDangerousOnly] = useState(false)
	return {
		profile,
		setProfile,
		teamId,
		setTeamId,
		statusId,
		setStatusId,
		query,
		setQuery,
		state,
		setState,
		typeIds,
		setTypeIds,
		dangerousOnly,
		setDangerousOnly,
	}
}

export type DistributionFilters = ReturnType<typeof useDistributionFilters>

// Ticked AND shown: a filter never leaves a hidden element in the proposal.
export function shownSelection(
	rows: MoyenRow[],
	choices: PoiChoice[],
	filters: DistributionFilters,
	selectedMoyens: ReadonlySet<string>,
	selectedPois: ReadonlySet<string>,
) {
	const shownMoyens = filterMoyens(rows, filters)
	const shownPois = filterPois(choices, filters)
	const assetIds = shownMoyens
		.filter((row) => !row.blocked && selectedMoyens.has(row.id))
		.map((row) => row.id)
	const poiIds = shownPois
		.filter((poi) => poi.state !== 'enRoute' && selectedPois.has(poi.id))
		.map((poi) => poi.id)
	return { shownMoyens, shownPois, assetIds, poiIds }
}
