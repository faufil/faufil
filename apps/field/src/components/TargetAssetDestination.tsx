import type { NextManeuver } from '@faufil/domain'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { TargetAssetTrip } from '../hooks/useTargetAssetDestination'
import { resolveDestinationEyebrow } from '../lib/destination-status'
import type { LocationReading } from '../lib/location/types'
import { joinStatusParts } from '../lib/trip-status'
import { DestinationCard } from './DestinationCard'
import { MissionBanner } from './MissionBanner'
import { PoiDestinationSheet } from './PoiDestinationSheet'

interface SheetProps {
	trip: TargetAssetTrip
	visible: boolean
	operationId: string
	outbox: FieldOutboxApi
	lastReading: LocationReading | null
	canUnassign: boolean
	coversTabs: boolean
	onNavigate?: () => void
	onLocate?: () => void
	onClose: () => void
}

// The trip sheet of a dispatch to another Moyen: the POI trip sheet's actions
// (« Je suis arrivé », « Annuler le trajet ») with the Moyen's name, icon and Type. Arrival
// is always by hand: a Moyen that moves has no arrival zone.
function TargetAssetTripSheet({ trip, ...props }: SheetProps) {
	const { t } = useTranslation()
	const { destination, target } = trip
	const status = joinStatusParts([
		resolveDestinationEyebrow(t, destination),
		trip.distanceLabel,
		trip.etaLabel,
		trip.positionLabel,
	])
	return (
		<PoiDestinationSheet
			visible={props.visible}
			operationId={props.operationId}
			outbox={props.outbox}
			poi={{
				id: destination.targetAssetId,
				name: destination.targetAssetName,
				icon: destination.icon,
				color: destination.color,
				// Without a position, (0, 0) is never shown: `currentTrip.status` below
				// replaces the sheet's own distance, and the caller hides « Naviguer ».
				lat: target?.lat ?? 0,
				lon: target?.lon ?? 0,
				address: null,
				typeName: destination.targetAssetTypeName,
			}}
			selfReading={props.lastReading}
			selfAssign={null}
			assignment={{
				id: destination.id,
				acknowledgedAt: destination.acknowledgedAt,
				arrivedAt: destination.arrivedAt,
			}}
			canUnassign={props.canUnassign}
			canModify={false}
			onEdit={() => {}}
			onDelete={() => {}}
			currentTrip={{ poiName: destination.targetAssetName, status }}
			onNavigate={props.onNavigate}
			onLocate={props.onLocate}
			coversTabs={props.coversTabs}
			onClose={props.onClose}
		/>
	)
}

function useSheetVisible(trip: TargetAssetTrip) {
	const [visible, setVisible] = useState(false)
	// A new dispatch starts closed, like the POI trip sheet.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the dispatch id is the reset trigger.
	useEffect(() => setVisible(false), [trip.destination.id])
	return [visible, setVisible] as const
}

interface CardProps {
	trip: TargetAssetTrip | null
	operationId: string
	outbox: FieldOutboxApi
	lastReading: LocationReading | null
	canUnassign: boolean
	navigation: { maneuver: NextManeuver | null } | null
	onStartNavigation: () => void
	onStopNavigation: () => void
}

// The map's destination card: « Rejoindre VSAV 2 », its distance and the age of its position.
// « Naviguer » follows the route to its last known position; without one, it says why.
export function TargetAssetDestinationCard({ trip, ...props }: CardProps) {
	return trip ? <TargetCard trip={trip} {...props} /> : null
}

function TargetCard({ trip, ...props }: CardProps & { trip: TargetAssetTrip }) {
	const { t } = useTranslation()
	const [sheetVisible, setSheetVisible] = useSheetVisible(trip)
	return (
		<>
			<DestinationCard
				icon={trip.destination.icon}
				poiName={trip.title}
				address={null}
				eyebrow={resolveDestinationEyebrow(t, trip.destination)}
				distanceLabel={trip.distanceLabel}
				etaLabel={joinStatusParts([trip.etaLabel, trip.positionLabel])}
				navigation={props.navigation}
				onOpen={() => setSheetVisible(true)}
				onStartNavigation={props.onStartNavigation}
				onStopNavigation={props.onStopNavigation}
				navigateBlockedReason={trip.target ? null : t('field.destination.noPosition')}
			/>
			<TargetAssetTripSheet
				trip={trip}
				visible={sheetVisible}
				operationId={props.operationId}
				outbox={props.outbox}
				lastReading={props.lastReading}
				canUnassign={props.canUnassign}
				coversTabs
				onNavigate={
					trip.target
						? () => {
								setSheetVisible(false)
								props.onStartNavigation()
							}
						: undefined
				}
				onClose={() => setSheetVisible(false)}
			/>
		</>
	)
}

interface BannerProps {
	trip: TargetAssetTrip
	operationId: string
	outbox: FieldOutboxApi
	lastReading: LocationReading | null
	canUnassign: boolean
	onViewRoute: () => void
	onLocate: (target: { id: string; lat: number; lon: number }) => void
}

// The « Moi » tab's banner, between the status card and the roster like a POI destination.
export function TargetAssetDestinationBanner({ trip, ...props }: BannerProps) {
	const { t } = useTranslation()
	const [sheetVisible, setSheetVisible] = useSheetVisible(trip)
	const { target } = trip
	return (
		<>
			<MissionBanner
				icon={trip.destination.icon}
				eyebrow={resolveDestinationEyebrow(t, trip.destination)}
				title={trip.title}
				distanceLabel={joinStatusParts([trip.distanceLabel, trip.positionLabel])}
				etaLabel={trip.etaLabel ?? undefined}
				onPress={() => setSheetVisible(true)}
				routeLabel={target ? t('field.destination.viewRoute') : undefined}
				onPressRoute={target ? props.onViewRoute : undefined}
			/>
			<TargetAssetTripSheet
				trip={trip}
				visible={sheetVisible}
				operationId={props.operationId}
				outbox={props.outbox}
				lastReading={props.lastReading}
				canUnassign={props.canUnassign}
				coversTabs={false}
				onLocate={
					target
						? () => {
								setSheetVisible(false)
								props.onLocate({ id: trip.destination.targetAssetId, ...target })
							}
						: undefined
				}
				onClose={() => setSheetVisible(false)}
			/>
		</>
	)
}
