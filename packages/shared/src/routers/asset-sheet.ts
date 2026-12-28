import { and, assetPositionHistory, assets, db, desc, eq, poiAssignments } from '@faufil/db'
import { type Trip, tripPath } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { hasReadingBefore } from '../asset-reading-before'
import {
	type NamedPoi,
	type PlannedRoute,
	TRIP_READ_MARGIN_MS,
	type TripDispatchRow,
	type TripRead,
	loadOperationPois,
	loadPlannedRoutes,
	poiNear,
	readTrips,
} from '../asset-trips'
import { requireOperationRole } from '../authorization'
import { REPLAY_ROLES } from '../replay-track'
import { protectedProcedure, router } from '../trpc'
import type { Context } from '../trpc-context'

// The server side of a Moyen's sheet: its Trajets, cut from the Trace
// at read time. The past of an Operation is not shown outside: same roles
// as the Rejeu, so neither the Observateur nor a public link.

const DAY_MS = 24 * 60 * 60 * 1000
// The drawn Trace of one Trajet, at most this many readings in all its pieces.
export const TRIP_GEOMETRY_MAX_POINTS = 500

const coordinatesSchema = z.array(z.tuple([z.number(), z.number()]))

const tripSummarySchema = z.object({
	id: z.string(),
	startedAt: z.date(),
	endedAt: z.date().nullable(),
	destination: z
		.object({ kind: z.enum(['poi', 'asset']), id: z.string().uuid(), name: z.string() })
		.nullable(),
	distanceMeters: z.number(),
	stops: z.array(
		z.object({
			startedAt: z.date(),
			durationSeconds: z.number(),
			lat: z.number(),
			lon: z.number(),
			poi: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
		}),
	),
	gaps: z.array(z.object({ startedAt: z.date(), endedAt: z.date(), distanceMeters: z.number() })),
	planned: z
		.object({ distanceMeters: z.number().nullable(), durationSeconds: z.number().nullable() })
		.nullable(),
})

type TripSummary = z.infer<typeof tripSummarySchema>

export async function requireTripReader(
	session: NonNullable<Context['session']>,
	operationId: string,
	assetId: string,
): Promise<void> {
	await requireOperationRole(session, operationId, [...REPLAY_ROLES])
	const [asset] = await db
		.select({ id: assets.id })
		.from(assets)
		.where(and(eq(assets.id, assetId), eq(assets.operationId, operationId)))
	if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Asset not in this Operation' })
}

function destinationOf(dispatch: TripDispatchRow | undefined): TripSummary['destination'] {
	if (dispatch?.poiId && dispatch.poiName !== null) {
		return { kind: 'poi', id: dispatch.poiId, name: dispatch.poiName }
	}
	if (dispatch?.targetAssetId && dispatch.targetAssetName !== null) {
		return { kind: 'asset', id: dispatch.targetAssetId, name: dispatch.targetAssetName }
	}
	return null
}

function summarize(
	trip: Trip,
	read: TripRead,
	routes: Map<string, PlannedRoute>,
	pois: ReadonlyArray<NamedPoi>,
): TripSummary {
	const route = trip.dispatchId ? routes.get(trip.dispatchId) : undefined
	return {
		id: trip.id,
		startedAt: trip.startedAt,
		endedAt: trip.endedAt,
		destination: destinationOf(trip.dispatchId ? read.dispatches.get(trip.dispatchId) : undefined),
		distanceMeters: trip.distanceMeters,
		stops: trip.stops.map((stop) => ({
			startedAt: stop.startedAt,
			durationSeconds: Math.round(stop.durationMs / 1000),
			lat: stop.lat,
			lon: stop.lon,
			poi: poiNear(pois, stop),
		})),
		gaps: trip.gaps,
		planned: route
			? { distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds }
			: null,
	}
}

async function summarizeAll(
	operationId: string,
	trips: Trip[],
	read: TripRead,
): Promise<{ summaries: TripSummary[]; routes: Map<string, PlannedRoute> }> {
	const dispatchIds = trips.flatMap((trip) => (trip.dispatchId ? [trip.dispatchId] : []))
	const hasStops = trips.some((trip) => trip.stops.length > 0)
	const [routes, pois] = await Promise.all([
		loadPlannedRoutes(dispatchIds),
		hasStops ? loadOperationPois(operationId) : Promise.resolve([]),
	])
	return { summaries: trips.map((trip) => summarize(trip, read, routes, pois)), routes }
}

// Where to look for the Trajet a `tripId` names: around its Dépêche, or around the
// departure instant it encodes.
async function windowOfTrip(
	operationId: string,
	assetId: string,
	tripId: string,
	now: Date,
): Promise<{ from: Date; to: Date }> {
	if (z.string().uuid().safeParse(tripId).success) {
		const [dispatch] = await db
			.select()
			.from(poiAssignments)
			.where(
				and(
					eq(poiAssignments.id, tripId),
					eq(poiAssignments.operationId, operationId),
					eq(poiAssignments.assetId, assetId),
				),
			)
		if (!dispatch) throw new TRPCError({ code: 'NOT_FOUND' })
		const end = dispatch.arrivedAt ?? dispatch.endedAt ?? now
		return {
			from: new Date(dispatch.startedAt.getTime() - TRIP_READ_MARGIN_MS),
			to: new Date(end.getTime() + TRIP_READ_MARGIN_MS),
		}
	}
	const departure = Date.parse(tripId)
	if (Number.isNaN(departure)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Bad tripId' })
	return { from: new Date(departure - TRIP_READ_MARGIN_MS), to: new Date(departure + DAY_MS) }
}

const assetInput = z.object({ operationId: z.string().uuid(), assetId: z.string().uuid() })

export const assetSheetTripsRouter = router({
	// The Trajets that start in [since, until), most recent first. 24 hours at most.
	listTrips: protectedProcedure
		.input(
			assetInput.extend({
				// `z.coerce.date()`: no data transformer, a browser sends an ISO string.
				since: z.coerce.date(),
				until: z.coerce.date(),
			}),
		)
		.output(
			z.object({
				trips: z.array(tripSummarySchema),
				truncated: z.boolean(),
				hasEarlier: z.boolean(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireTripReader(ctx.session, input.operationId, input.assetId)
			const span = input.until.getTime() - input.since.getTime()
			if (span <= 0 || span > DAY_MS) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'Window must be 24 hours at most' })
			}
			const read = await readTrips({
				operationId: input.operationId,
				assetId: input.assetId,
				from: new Date(input.since.getTime() - TRIP_READ_MARGIN_MS),
				to: new Date(input.until.getTime() + TRIP_READ_MARGIN_MS),
				now: new Date(),
			})
			const inWindow = read.trips.filter(
				(trip) => trip.startedAt >= input.since && trip.startedAt < input.until,
			)
			const [{ summaries }, hasEarlier] = await Promise.all([
				summarizeAll(input.operationId, inWindow, read),
				hasReadingBefore({ ...input, before: input.since }),
			])
			return { trips: summaries, truncated: read.truncated, hasEarlier }
		}),

	// One Trajet with its drawn Trace, cut at its gaps, and the first `ok` itinerary of
	// its Dépêche.
	getTrip: protectedProcedure
		.input(assetInput.extend({ tripId: z.string().min(1) }))
		.output(
			z.object({
				trip: tripSummarySchema,
				path: z.array(coordinatesSchema),
				plannedPath: coordinatesSchema.nullable(),
				truncated: z.boolean(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireTripReader(ctx.session, input.operationId, input.assetId)
			const now = new Date()
			const window = await windowOfTrip(input.operationId, input.assetId, input.tripId, now)
			const read = await readTrips({ ...input, ...window, now })
			const trip = read.trips.find((candidate) => candidate.id === input.tripId)
			if (!trip) throw new TRPCError({ code: 'NOT_FOUND' })
			const { summaries, routes } = await summarizeAll(input.operationId, [trip], read)
			const route = trip.dispatchId ? routes.get(trip.dispatchId) : undefined
			return {
				trip: summaries[0] as TripSummary,
				path: tripPath(read.points, trip, TRIP_GEOMETRY_MAX_POINTS),
				plannedPath: route ? route.coordinates : null,
				truncated: read.truncated,
			}
		}),

	// The Moyen's last Trajet, without its Trace, looked for in the 24 hours before its
	// last reading.
	lastTrip: protectedProcedure
		.input(assetInput)
		.output(z.object({ trip: tripSummarySchema.nullable(), truncated: z.boolean() }))
		.query(async ({ ctx, input }) => {
			await requireTripReader(ctx.session, input.operationId, input.assetId)
			const [last] = await db
				.select({ capturedAt: assetPositionHistory.capturedAt })
				.from(assetPositionHistory)
				.where(
					and(
						eq(assetPositionHistory.operationId, input.operationId),
						eq(assetPositionHistory.assetId, input.assetId),
					),
				)
				.orderBy(desc(assetPositionHistory.capturedAt))
				.limit(1)
			if (!last) return { trip: null, truncated: false }
			const read = await readTrips({
				...input,
				from: new Date(last.capturedAt.getTime() - DAY_MS),
				to: last.capturedAt,
				now: new Date(),
			})
			const [latest] = read.trips
			if (!latest) return { trip: null, truncated: read.truncated }
			const { summaries } = await summarizeAll(input.operationId, [latest], read)
			return { trip: summaries[0] ?? null, truncated: read.truncated }
		}),
})
