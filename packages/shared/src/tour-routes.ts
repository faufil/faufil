// The Tournées' planned legs, computed when `tour.list` finds them stale. The
// fingerprint covers points, avoided areas and `LEG_VERSION`, not a moving start's coordinates.
const LEG_VERSION = 2 // Climb and steps
import { createHash } from 'node:crypto'

import {
	and,
	asc,
	assetPositions,
	assetTypes,
	assets,
	db,
	desc,
	eq,
	inArray,
	isNull,
	poiAssignments,
	pointsOfInterest,
	tourRoutes,
	tourStops,
} from '@faufil/db'
import {
	type Tour,
	type TourLeg,
	type TourWithLegs,
	type ZoneGeometry,
	isMemberLevelOperationRole,
	toOrsProfile,
	tourLegSchema,
} from '@faufil/domain'

import { getOperationRole } from './authorization'
import { reportBackgroundFailure } from './background-task'
import { loadAvoidPolygons } from './distribution-planner'
import { resolveOwnOrganizationId } from './position-report'
import { emitTourChanged } from './realtime-events'
import { type RouteViaQuery, routeViaProvider } from './routing-via'

// A leg that couldn't be computed (ORS down, unknown position) is tried again this long after.
export const UNAVAILABLE_RETRY_MS = 60_000

type Point = { lat: number; lon: number }
type Session = Parameters<typeof getOperationRole>[0]

interface RouteInput {
	assetId: string
	operationId: string
	profile: RouteViaQuery['profile']
	// Where the first leg starts; null when nobody knows.
	start: Point | null
	// The POI the start stands on, when it is one.
	startPoiId: string | null
	stops: { poiId: string; point: Point | null }[]
	// Every Zone interdite and dangerous POI, those on the Tournée included.
	avoidPolygons: ZoneGeometry[]
	// A POI of the Tournée is itself dangerous: each leg then needs its own avoided areas.
	crossesDanger: boolean
	fingerprint: string
}

// A moving start (Moyen, target Asset) is keyed by its last Dépêche, never its coordinates.
async function lastDispatchId(assetId: string): Promise<string | null> {
	const [last] = await db
		.select({ id: poiAssignments.id })
		.from(poiAssignments)
		.where(eq(poiAssignments.assetId, assetId))
		.orderBy(desc(poiAssignments.createdAt))
		.limit(1)
	return last?.id ?? null
}

async function loadRouteInput(operationId: string, tour: Tour): Promise<RouteInput | null> {
	const { assetId, head } = tour
	const [asset] = await db
		.select({ profile: assetTypes.profile })
		.from(assets)
		.innerJoin(assetTypes, eq(assets.assetTypeId, assetTypes.id))
		.where(eq(assets.id, assetId))
	if (!asset) return null

	const poiIds = tour.stops.map((stop) => stop.poiId)
	if (head?.poiId) poiIds.push(head.poiId)
	const pois = await db.select().from(pointsOfInterest).where(inArray(pointsOfInterest.id, poiIds))
	const pointOf = (poiId: string): Point | null => {
		const poi = pois.find((row) => row.id === poiId)
		return poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null
	}

	// The head's destination if it is a POI, else a moving point: the target Asset of the
	// Dépêche, or the Moyen itself when it has none.
	const fixedStart = head?.poiId ? pointOf(head.poiId) : null
	let start = fixedStart
	if (!start) {
		const [position] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, head?.targetAssetId ?? assetId))
		start = position ? { lat: position.lat, lon: position.lon } : null
	}
	const stops = tour.stops.map((stop) => ({ poiId: stop.poiId, point: pointOf(stop.poiId) }))
	const [avoidPolygons, awayFromRoute] = await Promise.all([
		loadAvoidPolygons(operationId, new Set()),
		loadAvoidPolygons(operationId, new Set(poiIds)),
	])
	const startKey = fixedStart ?? head?.id ?? (await lastDispatchId(assetId))
	// Sorted: the rows come in no set order.
	const avoided = avoidPolygons.map((polygon) => JSON.stringify(polygon)).sort()
	const fingerprint = createHash('sha256')
		.update(JSON.stringify([LEG_VERSION, asset.profile, startKey, stops, avoided]))
		.digest('hex')
	return {
		assetId,
		operationId,
		profile: asset.profile,
		start,
		startPoiId: fixedStart ? (head?.poiId ?? null) : null,
		stops,
		avoidPolygons,
		crossesDanger: awayFromRoute.length !== avoidPolygons.length,
		fingerprint,
	}
}

const failedLeg = (poiId: string, status: 'unreachable' | 'unavailable'): TourLeg => ({
	poiId,
	status,
	geometry: null,
	durationSeconds: null,
	distanceMeters: null,
	ascentMeters: null,
	steps: [],
})

// One ORS call for the whole Tournée, then leg by leg only when ORS finds no path (to tell
// which leg) or a POI of the Tournée is dangerous: a leg avoids all but its own ends.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one call for the Tournée then the leg-by-leg fallback read as one sequence; route() shares legs, points, targets and poiAt with it, so splitting would only pass all four around
async function computeLegs(input: RouteInput): Promise<TourLeg[]> {
	const { profile, operationId, crossesDanger } = input
	if (!toOrsProfile(profile)) {
		return input.stops.map((stop) => failedLeg(stop.poiId, 'unavailable'))
	}
	const legs = new Map<string, TourLeg>()
	const chain: { poiId: string; point: Point }[] = []
	for (const stop of input.stops) {
		if (stop.point) chain.push({ poiId: stop.poiId, point: stop.point })
		else legs.set(stop.poiId, failedLeg(stop.poiId, 'unreachable'))
	}
	const [first] = chain
	if (!input.start && first) legs.set(first.poiId, failedLeg(first.poiId, 'unavailable'))

	const points = [...(input.start ? [input.start] : []), ...chain.map((stop) => stop.point)]
	// `targets[i]` is the POI the leg `points[i] → points[i + 1]` ends at.
	const targets = chain.slice(input.start ? 0 : 1).map((stop) => stop.poiId)

	// The POI each of `points` stands on.
	const poiAt = [...(input.start ? [input.startPoiId] : []), ...chain.map((stop) => stop.poiId)]

	const route = async (from: number, to: number) => {
		const ends = [poiAt[from], poiAt[to]].filter((poiId): poiId is string => !!poiId)
		const result = await routeViaProvider.routeVia({
			profile,
			points: points.slice(from, to + 1),
			avoidPolygons: crossesDanger
				? await loadAvoidPolygons(operationId, new Set(ends))
				: input.avoidPolygons,
		})
		for (const [offset, poiId] of targets.slice(from, to).entries()) {
			const leg = result.status === 'ok' ? result.legs[offset] : undefined
			legs.set(
				poiId,
				leg
					? { poiId, status: 'ok', ...leg }
					: failedLeg(poiId, result.status === 'not_found' ? 'unreachable' : 'unavailable'),
			)
		}
		return result.status
	}
	let legByLeg = crossesDanger
	if (!legByLeg && targets.length > 0) {
		legByLeg = (await route(0, targets.length)) === 'not_found' && targets.length > 1
	}
	if (legByLeg) {
		for (let index = 0; index < targets.length; index++) await route(index, index + 1)
	}
	return input.stops.map((stop) => legs.get(stop.poiId) ?? failedLeg(stop.poiId, 'unavailable'))
}

// Per Moyen: what is being computed, and whether a newer state was asked for meanwhile.
const inFlight = new Map<string, { fingerprint: string; outdated: boolean }>()

// Fire-and-forget: `tour.list` never waits for ORS. One computation per Moyen at a time.
function refresh(input: RouteInput, previous: TourLeg[] | null) {
	const running = inFlight.get(input.assetId)
	if (running) {
		running.outdated ||= running.fingerprint !== input.fingerprint
		return
	}
	const current = { fingerprint: input.fingerprint, outdated: false }
	inFlight.set(input.assetId, current)
	const run = async () => {
		const legs = await computeLegs(input)
		const values = {
			operationId: input.operationId,
			fingerprint: input.fingerprint,
			legs,
			computedAt: new Date(),
		}
		await db
			.insert(tourRoutes)
			.values({ assetId: input.assetId, ...values })
			.onConflictDoUpdate({ target: tourRoutes.assetId, set: values })
		// A retry that changes nothing stays quiet, or clients would refetch forever.
		const stored = legs.map((leg) => tourLegSchema.parse(leg))
		return JSON.stringify(stored) !== JSON.stringify(previous)
	}
	run()
		.catch((error) => {
			reportBackgroundFailure('tour.route', { assetId: input.assetId }, error)
			return false
		})
		.then((changed) => {
			inFlight.delete(input.assetId)
			// Outdated: whoever asked got `null`, the event makes them ask again.
			if (changed || current.outdated) emitTourChanged(input.operationId)
		})
}

async function legsOf(operationId: string, tour: Tour): Promise<TourLeg[] | null> {
	if (tour.stops.length === 0) return []
	const input = await loadRouteInput(operationId, tour)
	if (!input) return null
	const [stored] = await db.select().from(tourRoutes).where(eq(tourRoutes.assetId, tour.assetId))
	const current = stored?.fingerprint === input.fingerprint ? stored : null
	// Parsed so the key order matches what `refresh` compares against (jsonb reorders keys).
	const legs = current ? current.legs.map((leg) => tourLegSchema.parse(leg)) : null
	const retry =
		current?.legs.some((leg) => leg.status === 'unavailable') &&
		Date.now() - current.computedAt.getTime() >= UNAVAILABLE_RETRY_MS
	if (!current || retry) refresh(input, legs)
	return legs
}

// A leg may start where its Moyen is, so its geometry is a Position: a field account gets
// those of its own Organization only, the Organization boundary. `null` for the other roles.
async function assetsVisibleTo(session: Session, operationId: string): Promise<Set<string> | null> {
	const role = await getOperationRole(session, operationId)
	if (!isMemberLevelOperationRole(role)) return null
	const organizationId = await resolveOwnOrganizationId(session.user.id, operationId)
	if (!organizationId) return new Set()
	const own = await db
		.select({ id: assets.id })
		.from(assets)
		.where(and(eq(assets.operationId, operationId), eq(assets.organizationId, organizationId)))
	return new Set(own.map((asset) => asset.id))
}

// Every Moyen of the Operation that has an active Dépêche or planned POIs.
export async function listTours(session: Session, operationId: string): Promise<TourWithLegs[]> {
	const visible = await assetsVisibleTo(session, operationId)
	const [stops, heads] = await Promise.all([
		db
			.select()
			.from(tourStops)
			.where(eq(tourStops.operationId, operationId))
			.orderBy(asc(tourStops.assetId), asc(tourStops.rank)),
		db
			.select()
			.from(poiAssignments)
			.where(and(eq(poiAssignments.operationId, operationId), isNull(poiAssignments.endedAt))),
	])
	const tours = new Map<string, Tour>()
	const tourOf = (assetId: string) => {
		let tour = tours.get(assetId)
		if (!tour) {
			tour = { assetId, head: null, stops: [] }
			tours.set(assetId, tour)
		}
		return tour
	}
	for (const head of heads) tourOf(head.assetId).head = head
	// A Moyen with a Dépêche only is a Tournée of one POI: kept.
	for (const stop of stops) tourOf(stop.assetId).stops.push(stop)
	return Promise.all(
		[...tours.values()].map(async (tour) => ({
			...tour,
			legs: !visible || visible.has(tour.assetId) ? await legsOf(operationId, tour) : [],
		})),
	)
}
