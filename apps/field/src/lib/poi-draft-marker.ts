import { mapColors } from '../theme/map-colors'
import type { PoiCreationState } from './poi-creation-flow'

// What the map shows while a POI is being created: the reticle, then a marker where the
// POI will go.

// The reticle shows only while the position is still being aimed. Once it is
// frozen (a type chosen, or « Tous les types » open), `draftMarker` shows it instead.
export function isAiming(state: PoiCreationState): boolean {
	return state.step === 'choosing-type' && state.position === null
}

// Marks the kept position while « Tous les types » is open, before any type is chosen:
// no type yet, so the stand-in color of a POI without one.
const KEPT_POSITION_ICON = 'MapPin'

// The POI being filled, drawn on the map where it will be created (planche 20).
export function draftMarker(state: PoiCreationState) {
	if (state.step === 'choosing-type' && state.position) {
		return {
			clientId: 'draft',
			name: '',
			lat: state.position.lat,
			lon: state.position.lon,
			icon: KEPT_POSITION_ICON,
			color: mapColors.untypedPoi,
		} as const
	}
	if (state.step !== 'filling') return null
	return {
		clientId: 'draft',
		name: state.name,
		lat: state.position.lat,
		lon: state.position.lon,
		icon: state.poiType.icon,
		color: state.poiType.color,
	}
}
