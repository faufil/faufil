import type { OperationPerimeter } from '@faufil/domain'
import { useRef } from 'react'

import type { OfflineMapCardState, OfflinePackSnapshot } from '../lib/offline-map-card'
import { type OfflineZoneView, offlineZoneView } from '../lib/offline-map-zone'

interface Args {
	zoneOpen: boolean
	cardState: OfflineMapCardState
	pack: OfflinePackSnapshot | null
	perimeter: OperationPerimeter | null
}

interface HeldView {
	state: OfflineMapCardState
	zone: OfflineZoneView | null
}

// The state and zone the « Carte hors ligne » line and the zone sheet show.
// Just after « Télécharger », the pack exists before its first status: the line
// reads `loading` for that instant. The open sheet keeps what it showed, its button spinning
// on `busy`, instead of closing.
export function useHeldZoneView({ zoneOpen, cardState, pack, perimeter }: Args): HeldView {
	const shown = useRef<HeldView | null>(null)
	const waitingForStatus = cardState.kind === 'loading' && pack !== null
	const held = zoneOpen && waitingForStatus ? shown.current : null
	const view = held ?? {
		state: cardState,
		zone: offlineZoneView(cardState, pack?.metadata ?? null, perimeter),
	}
	shown.current = view.zone ? view : null
	return view
}
