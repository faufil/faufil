import { useEffect } from 'react'

import { useAssetTripDrawing } from '../asset-trip-drawing'
import type { PhoneSheet } from './use-phone-sheet'

// On a phone, a Moyen's sheet opens with the panel at its medium height, and
// a Trajet or an Historique line it draws brings the panel down from full screen, so the map
// shows it (the map frames it above the panel, use-map-bottom-inset.ts). Renders nothing; its
// own component so each new drawing re-renders only this.
export function PhoneAssetSheetFollower({
	assetId,
	phoneSheet,
}: {
	assetId: string
	phoneSheet: PhoneSheet
}) {
	const { setSheetHeight, revealMap } = phoneSheet
	const frameKey = useAssetTripDrawing()?.frameKey
	// biome-ignore lint/correctness/useExhaustiveDependencies: again for each Moyen opened.
	useEffect(() => setSheetHeight('medium'), [assetId, setSheetHeight])
	useEffect(() => {
		if (frameKey) revealMap()
	}, [frameKey, revealMap])
	return null
}
