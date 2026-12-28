// The average speed of each dispatched Moyen whose position is no longer
// fresh: what the App Coordination needs to move its point fantôme along the route. Lives
// beside `position.ts` (merged into the same `position` router) because that file is at its
// size limit.
import {
	and,
	assetPositionHistory,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	db,
	desc,
	eq,
	gte,
	isNull,
	poiAssignments,
} from '@faufil/db'
import { averageSpeedMetersPerSecond, averageSpeedSchema, isPositionEstimable } from '@faufil/domain'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { createObserverThrottle } from '../observer-rate-limit'
import { protectedProcedure, router } from '../trpc'
import { estimateMaxMinutesByProfile } from './position-estimate-policy'

// A trip longer than this many Trace points keeps its latest ones; at one point every few
// seconds that still covers hours, past the longest estimate (3 hours on foot).
const MAX_TRACE_POINTS = 20_000

// OBSERVER (public link) is throttled, as on routing.coverage.
const throttleObserver = createObserverThrottle(60_000, 30)

// The latest points since `startedAt`, and the instant the average is measured from: the
// dispatch start, or the first point kept when the trip was cut.
async function recentTrip(operationId: string, assetId: string, startedAt: Date) {
	const points = await db
		.select({
			lat: assetPositionHistory.lat,
			lon: assetPositionHistory.lon,
			capturedAt: assetPositionHistory.capturedAt,
		})
		.from(assetPositionHistory)
		.where(
			and(
				eq(assetPositionHistory.operationId, operationId),
				eq(assetPositionHistory.assetId, assetId),
				gte(assetPositionHistory.capturedAt, startedAt),
			),
		)
		.orderBy(desc(assetPositionHistory.capturedAt))
		.limit(MAX_TRACE_POINTS)
	const oldestKept = points.at(-1)
	const cut = points.length === MAX_TRACE_POINTS && oldestKept
	return { points, from: cut ? oldestKept.capturedAt : startedAt }
}

export const positionAverageSpeedRouter = router({
	listAverageSpeeds: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(averageSpeedSchema))
		.query(async ({ ctx, input }) => {
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			throttleObserver(role, ctx.session.user.id)
			const rows = await db
				.select({
					assetId: assetPositions.assetId,
					lastCapturedAt: assetPositions.lastCapturedAt,
					profile: assetTypes.profile,
					statusCode: assetStatusDefinitions.code,
					startedAt: poiAssignments.startedAt,
				})
				.from(assetPositions)
				.innerJoin(assets, eq(assets.id, assetPositions.assetId))
				.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
				.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
				.innerJoin(
					poiAssignments,
					and(eq(poiAssignments.assetId, assets.id), isNull(poiAssignments.endedAt)),
				)
				.where(eq(assetPositions.operationId, input.operationId))

			const now = new Date()
			const maxMinutesByProfile = await estimateMaxMinutesByProfile(input.operationId)
			// One active dispatch per Moyen is the rule; should two survive, the latest wins.
			const startedAtByAsset = new Map<string, Date>()
			for (const row of rows) {
				if (!isPositionEstimable({ ...row, now, maxMinutesByProfile })) continue
				const known = startedAtByAsset.get(row.assetId)
				if (!known || row.startedAt > known) startedAtByAsset.set(row.assetId, row.startedAt)
			}

			return Promise.all(
				[...startedAtByAsset].map(async ([assetId, startedAt]) => {
					const trip = await recentTrip(input.operationId, assetId, startedAt)
					return {
						assetId,
						speedMetersPerSecond: averageSpeedMetersPerSecond(trip.points, trip.from),
					}
				}),
			)
		}),
})
