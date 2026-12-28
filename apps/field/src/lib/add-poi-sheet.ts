import {
	type AimedPosition,
	type PoiCreationState,
	type PoiTypeOption,
	keepType,
} from './poi-creation-flow'

// « Ajouter un POI » offers the first four types of the Operation. "First four"
// only means anything because the catalog has an explicit order, set on App PC.
export const QUICK_TYPE_COUNT = 4

export function quickTypes<T extends PoiTypeOption>(types: readonly T[]): T[] {
	return types.slice(0, QUICK_TYPE_COUNT)
}

// « Tous les types » is only worth showing when it would reveal something more.
export function needsAllTypesButton(types: readonly PoiTypeOption[]): boolean {
	return types.length > QUICK_TYPE_COUNT
}

// Accents and case don't count: « chateau » finds « Château d’eau ». Nor does the
// apostrophe: a phone keyboard types ' where the catalog has ’.
function foldForSearch(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/’/g, "'")
		.toLocaleLowerCase('fr')
		.trim()
}

export function filterPoiTypes<T extends PoiTypeOption>(types: readonly T[], query: string): T[] {
	const needle = foldForSearch(query)
	if (needle.length === 0) return [...types]
	return types.filter((poiType) => foldForSearch(poiType.name).includes(needle))
}

function withAllTypes(state: PoiCreationState, showAllTypes: boolean): PoiCreationState {
	if (state.step === 'choosing-type' || state.step === 'changing-type') {
		return { ...state, showAllTypes }
	}
	return state
}

// The full list is a taller sheet that would move the reticle: the position is read
// at this tap and kept. A type change, or a found place, holds its own position.
export function openAllTypes(state: PoiCreationState, aimed: AimedPosition): PoiCreationState {
	const aiming = state.step === 'choosing-type' && !state.position
	return withAllTypes(aiming ? { ...state, position: aimed } : state, true)
}

export function showsAllTypes(state: PoiCreationState): boolean {
	return (state.step === 'choosing-type' || state.step === 'changing-type') && state.showAllTypes
}

// The sheet's back arrow: from all the types to the first four, and from the first four of
// « Changer de type » to the form. The user aims again, except at a found place.
export function goBack(state: PoiCreationState): PoiCreationState {
	if (state.step === 'choosing-type' && state.showAllTypes) {
		const kept = state.placeName === undefined ? null : state.position
		return { ...state, showAllTypes: false, position: kept }
	}
	if (showsAllTypes(state)) return withAllTypes(state, false)
	return keepType(state)
}
