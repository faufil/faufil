import { useOperationWorkspace } from '../workspace-context'

interface BottomSpotState {
	phoneSheet: { mapInset: number }
	drawModeActive: boolean
	poiPlacement: { placing: boolean }
	editingZone: unknown
}

// A control over the bottom of the map sits above the phone panel (no inset on a desktop).
// There, the bar of a Zone being drawn or reshaped, or of a point being placed, takes
// that spot: `taken` says the control steps aside.
export function phoneMapBottomSpot(state: BottomSpotState) {
	const inset = state.phoneSheet.mapInset
	if (inset <= 0) return { lift: undefined, taken: false }
	const taken = state.drawModeActive || state.poiPlacement.placing || !!state.editingZone
	return { lift: { bottom: inset + 12 }, taken }
}

export function usePhoneMapBottomSpot() {
	return phoneMapBottomSpot(useOperationWorkspace())
}
