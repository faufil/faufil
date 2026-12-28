import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDestinationProgress } from '../hooks/useDestinationProgress'
import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { useMeTourNext } from '../hooks/useMeTourNext'
import { destinationSheetAssignment, destinationSheetPoi } from '../lib/destination-sheet-input'
import { resolveDestinationEyebrow } from '../lib/destination-status'
import type { LocationReading } from '../lib/location/types'
import { requestTourSheet } from '../lib/tour-sheet-request'
import { describeTrip } from '../lib/trip-status'
import type { RouterOutputs } from '../lib/trpc'
import { MissionBanner } from './MissionBanner'
import { PoiDestinationSheet } from './PoiDestinationSheet'
import { TourNextCard } from './TourNextCard'

type Destination = NonNullable<RouterOutputs['poiAssignment']['myCurrent']>

interface Props {
	operationId: string
	destination: Destination | null | undefined
	lastReading: LocationReading | null
	outbox: FieldOutboxApi
	canUnassign: boolean
	onViewRoute: () => void
	onLocatePoi: (poi: { id: string; lat: number; lon: number }) => void
}

// Moi's destination banner (between the status card and the roster) and its
// sheet. The Tournée's next point under it, which opens the map's Tournée sheet.
export function DestinationSection({
	operationId,
	destination,
	lastReading,
	outbox,
	canUnassign,
	onViewRoute,
	onLocatePoi,
}: Props) {
	const { t } = useTranslation()
	const [sheetVisible, setSheetVisible] = useState(false)
	// POI Type, distance and time left, the same figures as the map card.
	const { poiType, distanceLabel, etaLabel } = useDestinationProgress({
		operationId,
		destination,
		lastReading,
	})
	const tourNext = useMeTourNext(operationId, lastReading)
	const openTour = () => {
		requestTourSheet()
		onViewRoute()
	}

	// The dispatch can end (or the 15s poll lag) with the sheet open: close it, so a later
	// *new* destination doesn't reopen a sheet nobody asked for (same as MapScreen's).
	useEffect(() => {
		if (sheetVisible && !destination) setSheetVisible(false)
	}, [sheetVisible, destination])

	return (
		<>
			<TourNextCard next={tourNext} onPress={openTour}>
				{destination && poiType && (
					<MissionBanner
						icon={poiType.icon}
						eyebrow={resolveDestinationEyebrow(t, destination)}
						title={destination.poiName}
						distanceLabel={distanceLabel}
						etaLabel={etaLabel ?? undefined}
						onPress={() => setSheetVisible(true)}
						routeLabel={t('field.destination.viewRoute')}
						onPressRoute={onViewRoute}
						embedded={tourNext !== null}
					/>
				)}
			</TourNextCard>
			<PoiDestinationSheet
				visible={sheetVisible}
				operationId={operationId}
				outbox={outbox}
				poi={destinationSheetPoi(destination, poiType)}
				selfReading={lastReading}
				// Only the caller's own destination here, so never « Y aller ».
				selfAssign={null}
				assignment={destinationSheetAssignment(destination)}
				canUnassign={canUnassign}
				// edit/delete is the Map tab's own gesture.
				canModify={false}
				onEdit={() => {}}
				onDelete={() => {}}
				currentTrip={describeTrip(t, destination, distanceLabel, etaLabel)}
				// The tabs stay visible under it here.
				coversTabs={false}
				onLocate={() => {
					if (!destination) return
					// Closed before switching to the Map tab.
					setSheetVisible(false)
					onLocatePoi({ id: destination.poiId, lat: destination.lat, lon: destination.lon })
				}}
				onClose={() => setSheetVisible(false)}
			/>
		</>
	)
}
