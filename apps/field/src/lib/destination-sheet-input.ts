import type { IconName } from '@faufil/domain'

import type { RouterOutputs } from './trpc'

type Destination = NonNullable<RouterOutputs['poiAssignment']['myCurrent']>

// Moi's PoiDestinationSheet inputs, read off the caller's own destination (DestinationSection).
export function destinationSheetPoi(
	destination: Destination | null | undefined,
	poiType: { icon: IconName; color: string; name: string } | undefined,
) {
	if (!destination || !poiType) return null
	return {
		id: destination.poiId,
		name: destination.poiName,
		icon: poiType.icon,
		color: poiType.color,
		lat: destination.lat,
		lon: destination.lon,
		address: destination.poiAddress,
		typeName: poiType.name,
	}
}

export function destinationSheetAssignment(destination: Destination | null | undefined) {
	if (!destination) return null
	const { id, acknowledgedAt, arrivedAt } = destination
	return { id, acknowledgedAt, arrivedAt }
}
