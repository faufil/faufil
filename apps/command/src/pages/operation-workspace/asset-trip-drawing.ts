import { useSyncExternalStore } from 'react'

import type { TripDrawing } from './asset-sheet/asset-sheet-trip-view'

// What a Moyen's sheet draws on the map. Its tab writes it, `MapAssetTripLayer`
// and the Trace (`useMapTrails`) read it: a tiny store, like routing-poi-marks.ts.
export interface AssetTripDrawing {
	assetId: string
	trips: TripDrawing[]
	// Changes when the map must frame the Trajets again (another one chosen, « Tout afficher »).
	frameKey: string
	light?: boolean // « Historique »: the day's Trajets in a light line
	here?: { lat: number; lon: number; label: string } | null // where it was at the chosen event
}

let drawing: AssetTripDrawing | null = null
const listeners = new Set<() => void>()

export function setAssetTripDrawing(next: AssetTripDrawing | null) {
	drawing = next
	for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export function useAssetTripDrawing(): AssetTripDrawing | null {
	return useSyncExternalStore(subscribe, () => drawing)
}

// The Moyen whose Trace hides while its Trajets are drawn.
export function useAssetTripDrawnAssetId(): string | null {
	return useSyncExternalStore(subscribe, () => drawing?.assetId ?? null)
}
