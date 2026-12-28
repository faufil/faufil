import { useQuery } from '@tanstack/react-query'

import { useNow } from '@/hooks/use-now'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import type { AssetRowItemProps } from '../asset-row-item'
import { positionViaSms, useSmsReceipts } from '../sms-receipts'
import { destinationPoiType, progressOf, usePausedSince } from './asset-sheet-pause-destination'
import type { AssetSheetNowData } from './asset-sheet-types'

type ActivePoiAssignmentRow = RouterOutputs['poiAssignment']['listActive'][number]
type Tour = RouterOutputs['tour']['list'][number]

// No tRPC transformer: a `Date` of an output type is an ISO string in the browser.
const date = (value: Date | string) => new Date(value)
const dateOrNull = (value: Date | string | null | undefined) => (value ? new Date(value) : null)

// « Maintenant » reads Pilotage's own queries: cache hits. New calls: the last
// Trajet, never for an Observateur, and the start of a Pause.
export function useAssetSheetNowData({
	operationId,
	rowProps,
	activeAssignment,
	canReadPast,
}: {
	operationId: string
	rowProps: AssetRowItemProps
	activeAssignment: ActivePoiAssignmentRow | undefined
	canReadPast: boolean
}): { data: AssetSheetNowData; tour: Tour | undefined } {
	const trpc = useTRPC()
	const now = new Date(useNow(15_000))
	const { row, statuses, position, dispatchProgress, soloOuting, alarm, crew } = rowProps.asset
	// A Dépêche is one Trajet: no « Dernier trajet » until it arrives.
	const enRoute = !!dispatchProgress && !dispatchProgress.arrivedAt
	const { data: threads } = useQuery(
		trpc.message.threads.queryOptions({ operationId, unreadScope: 'ascending' }),
	)
	const { data: tours } = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const smsReceipts = useSmsReceipts(operationId)
	const statusCode = statuses.find((status) => status.id === row.statusId)?.code ?? null
	const paused = statusCode === 'unavailable'
	const pausedSince = usePausedSince({ operationId, assetId: row.id, paused })
	const { data: lastTrip } = useQuery({
		...trpc.assetSheet.lastTrip.queryOptions({ operationId, assetId: row.id }),
		enabled: canReadPast && !enRoute,
	})

	const tour = tours?.find((candidate) => candidate.assetId === row.id)
	const poiName = (poiId: string) => pois?.find((poi) => poi.id === poiId)?.name ?? ''
	const thread = threads?.find(
		(candidate) => candidate.targetType === 'asset' && candidate.targetAssetId === row.id,
	)
	const trip = lastTrip?.trip

	return {
		tour,
		data: {
			now,
			statusCode,
			pausedSince,
			alarm: alarm ? { cause: alarm.cause, openedAt: date(alarm.openedAt) } : null,
			checkIn: soloOuting
				? { dueAt: date(soloOuting.nextCheckInDueAt), graceMinutes: soloOuting.graceMinutes }
				: null,
			position: position
				? {
						lat: position.lat,
						lon: position.lon,
						accuracy: position.accuracy,
						speed: position.speed,
						capturedAt: date(position.lastCapturedAt),
						sms: positionViaSms(smsReceipts, row.id, date(position.lastCapturedAt)),
					}
				: null,
			destination:
				dispatchProgress && activeAssignment
					? {
							name: dispatchProgress.poiName,
							distanceMeters: dispatchProgress.distanceMeters,
							durationSeconds: dispatchProgress.durationSeconds,
							approximate: dispatchProgress.approximate,
							progress: progressOf(
								dispatchProgress.distanceMeters,
								activeAssignment.initialDistanceMeters,
							),
							startedAt: date(activeAssignment.startedAt),
							acknowledgedAt: dateOrNull(activeAssignment.acknowledgedAt),
							arrivedAt: dateOrNull(dispatchProgress.arrivedAt),
							poiType: destinationPoiType(activeAssignment.poiId, pois, poiTypes),
						}
					: null,
			soloOuting: soloOuting
				? {
						nextCheckInDueAt: date(soloOuting.nextCheckInDueAt),
						lastCheckInAt: dateOrNull(soloOuting.lastCheckInAt),
						plannedEndAt: date(soloOuting.plannedEndAt),
					}
				: null,
			tourStops: [...(tour?.stops ?? [])]
				.sort((a, b) => a.rank - b.rank)
				.map((stop) => ({ id: stop.id, name: poiName(stop.poiId) })),
			crew: crew.flatMap((member) =>
				member.userId
					? [
							{
								userId: member.userId,
								name: member.userName,
								image: member.userImage,
								since: date(member.startedAt),
								battery: rowProps.asset.presenceByUser.get(member.userId)?.batteryLevel ?? null,
							},
						]
					: [],
			),
			lastMessage: thread?.lastMessage
				? {
						text: thread.lastMessage.text,
						authorName: thread.lastMessage.authorName,
						at: date(thread.lastMessage.createdAt),
					}
				: null,
			lastTrip:
				trip && !enRoute
					? {
							destinationName: trip.destination?.name ?? null,
							startedAt: date(trip.startedAt),
							endedAt: dateOrNull(trip.endedAt),
							distanceMeters: trip.distanceMeters,
						}
					: null,
		},
	}
}
