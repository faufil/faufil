import type { IconName } from '@faufil/domain'

// The POI creation flow, as a state machine with no React and no
// network in it, so the parts that actually went wrong before can be tested.
//
// The old flow armed a placement mode, then created the POI on a long press — server
// call first, with a generic name and whichever type happened to be first in an
// unordered list — and only then opened a sheet to *correct* what had just been
// broadcast to every team. Three defects in one: a placeholder POI existed before its
// author had typed anything, the type was chosen by insertion order, and a long press
// is neither discoverable nor glove-friendly.
//
// The invariant this module exists to hold: **nothing is written before the final
// confirmation**. Every state below is local; only `readyToCreate` produces a payload,
// and only the caller's explicit submit turns that into a request.

export interface PoiTypeOption {
	id: string
	name: string
	color: string
	// The Type's own danger default, which pre-fills the POI's flag.
	dangerous: boolean
	// Kept on the option so the rail and both sheets can render the Type without a
	// second lookup; the flow logic itself never reads it.
	icon: IconName
}

export interface AimedPosition {
	lat: number
	lon: number
}

export type PoiCreationState =
	// Nothing in progress, and no reticle on screen.
	| { step: 'idle' }
	// « Ajouter un POI » is open; `position` stays null while the user aims with the reticle,
	// and « Tous les types » captures it, as its taller sheet would move the reticle.
	| {
			step: 'choosing-type'
			showAllTypes: boolean
			position: AimedPosition | null
			// Set when started from a found place: its name seeds the POI's, and its
			// position stays the POI's whatever the reticle points at.
			placeName?: string
	  }
	// A type has been chosen: the aimed position is frozen here and never re-read from
	// the map again, so scrolling afterwards cannot drag the point being created.
	| ({ step: 'filling' } & PoiDraft)
	// « Changer de type » — back to the type list, deliberately keeping the frozen position,
	// and the draft as it was, should the user go back to the form without choosing.
	| ({ step: 'changing-type'; showAllTypes: boolean } & PoiDraft)

interface PoiDraft {
	position: AimedPosition
	poiType: PoiTypeOption
	name: string
	dangerous: boolean
}

export const IDLE: PoiCreationState = { step: 'idle' }

export function openAddSheet(): PoiCreationState {
	return { step: 'choosing-type', showAllTypes: false, position: null }
}

// Picking a type is the moment the aim is committed. `aimedPosition` is read once,
// here, and carried in the state from then on, unless « Tous les types » already holds one.
export function chooseType(
	state: PoiCreationState,
	poiType: PoiTypeOption,
	aimedPosition: AimedPosition,
	// The type's own label seeds the name ("name / type / position / danger
	// in one step" — a default the user can overwrite, never a blank field).
	defaultName: string = poiType.name,
): PoiCreationState {
	if (state.step === 'changing-type') {
		// "Changer" keeps the position the user originally aimed at; only the
		// type, its danger default and (if untouched) the name follow the new choice.
		return {
			step: 'filling',
			position: state.position,
			poiType,
			name: state.name,
			dangerous: poiType.dangerous,
		}
	}
	const fromPlace = state.step === 'choosing-type' ? state.placeName : undefined
	return {
		step: 'filling',
		position: (state.step === 'choosing-type' && state.position) || aimedPosition,
		poiType,
		name: fromPlace || defaultName,
		dangerous: poiType.dangerous,
	}
}

export function requestTypeChange(state: PoiCreationState): PoiCreationState {
	if (state.step !== 'filling') return state
	return { ...state, step: 'changing-type', showAllTypes: false }
}

// Back to the form from « Changer de type », with the type and danger it had.
export function keepType(state: PoiCreationState): PoiCreationState {
	if (state.step !== 'changing-type') return state
	const { showAllTypes: _list, ...draft } = state
	return { ...draft, step: 'filling' }
}

export function setName(state: PoiCreationState, name: string): PoiCreationState {
	if (state.step !== 'filling') return state
	return { ...state, name }
}

export function setDangerous(state: PoiCreationState, dangerous: boolean): PoiCreationState {
	if (state.step !== 'filling') return state
	return { ...state, dangerous }
}

// Cancelling from any step. Returns to idle and drops everything — there is nothing to
// roll back, because nothing was ever written.
export function cancel(): PoiCreationState {
	return IDLE
}

export interface PoiCreationPayload {
	name: string
	poiTypeId: string
	lat: number
	lon: number
	dangerous: boolean
}

// The single server call of the whole flow. Null unless the state actually holds
// everything — no partial writes, and no "create now, fix later".
//
// An emptied name falls back to the type's label rather than being rejected: the user
// cleared a pre-filled field, which reads as "I don't want to name it", not as an
// error. No POI can be born nameless either way.
export function readyToCreate(state: PoiCreationState): PoiCreationPayload | null {
	if (state.step !== 'filling') return null
	const trimmed = state.name.trim()
	return {
		name: trimmed.length > 0 ? trimmed : state.poiType.name,
		poiTypeId: state.poiType.id,
		lat: state.position.lat,
		lon: state.position.lon,
		dangerous: state.dangerous,
	}
}

// The geocoder door ("add this place as a POI") shares the same sheets and the
// same no-write-before-confirm rule; it only differs in where the position comes from.
// It opens the choice of a Type, like « Ajouter un POI »: picking the first Type
// of the Opération for the person once made a « Fumée », « Dangereux » checked.
export function startFromPlace(position: AimedPosition, placeName: string): PoiCreationState {
	return { step: 'choosing-type', showAllTypes: false, position, placeName }
}
