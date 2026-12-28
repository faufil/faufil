import type { LocationReading } from '../lib/location/types'
import { type TourNextLine, describeTourNext } from '../lib/tour-next-line'
import { useMyTour } from './useMyTour'

// The line under Moi's destination, from the same live Tournée as the map
// (`useMyTour` follows `tour.changed`, so a change made from the PC shows without a relaunch).
export function useMeTourNext(operationId: string, lastReading: LocationReading | null) {
	const tour = useMyTour({ operationId, lastReading })
	const line: TourNextLine | null = tour.assetId ? describeTourNext(tour.view) : null
	return line
}
