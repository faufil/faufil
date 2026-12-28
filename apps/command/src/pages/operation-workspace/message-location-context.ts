import { createContext, useContext } from 'react'

import type { LocationFocus } from './message-location-view'
import type { AssetPositionRow } from './messages-row-types'

// What the open conversation knows to show a Message's place and mentions on the map.
// Absent (null) on the map bubble: the place card and the mentions are then plain text.
export interface MessageLocationActions {
	// The Operation's POIs now, to say one moved or was deleted; `undefined` while loading.
	pois: ReadonlyArray<{ id: string; lat: number | null; lon: number | null }> | undefined
	// The Moyens the reader sees on the map, by id, with their position now.
	assetIds: ReadonlySet<string>
	positionByAssetId: ReadonlyMap<string, AssetPositionRow>
	// Absent where there is no map to show it on.
	showLocation?: (focus: LocationFocus) => void
	centerOnAsset?: (assetId: string) => void
}

export const MessageLocationContext = createContext<MessageLocationActions | null>(null)

export function useMessageLocationActions(): MessageLocationActions | null {
	return useContext(MessageLocationContext)
}

// A mention opens the Moyen only when the reader's map shows it now.
export function canShowMentionedAsset(actions: MessageLocationActions | null, assetId: string) {
	if (!actions?.centerOnAsset || !actions.assetIds.has(assetId)) return false
	return actions.positionByAssetId.has(assetId)
}
