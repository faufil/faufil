import type { ReactNode } from 'react'

import type { TargetAssetTrip } from '../hooks/useTargetAssetDestination'

// The dispatch the route, navigation and card follow: to a POI, or else to a Moyen.
export function currentTripId(
	poi: { id: string } | null | undefined,
	moyen: TargetAssetTrip | null,
) {
	return poi?.id ?? moyen?.destination.id
}

// The tour's next POI, then the destination POI, then the Moyen to join.
export function firstCard(...cards: ReactNode[]): ReactNode {
	return cards.find(Boolean) ?? null
}
