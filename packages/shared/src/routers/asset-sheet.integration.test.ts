import {
	assetPositionHistory,
	db,
	eq,
	operationMembers,
	poiAssignmentRoutes,
	poiAssignments,
	pool,
	sessions,
	users,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import type { Session, User } from 'better-auth'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE
const LAT = 48.85
// ~100 m east per reading, one reading every 10 s (36 km/h).
const STEP_DEG_LON = 100 / (111_320 * Math.cos((LAT * Math.PI) / 180))

async function insertDrive(params: {
	operationId: string
	assetId: string
	from: number
	minutes: number
}): Promise<number> {
	const steps = (params.minutes * MINUTE) / 10_000
	const rows = Array.from({ length: steps + 1 }, (_, k) => {
		const at = new Date(params.from + k * 10_000)
		return {
			id: crypto.randomUUID(),
			assetId: params.assetId,
			operationId: params.operationId,
			lat: LAT,
			lon: 2.35 + k * STEP_DEG_LON,
			capturedAt: at,
			computedAt: at,
		}
	})
	await db.insert(assetPositionHistory).values(rows)
	return params.from + steps * 10_000
}

// A UTC midnight a few days back, so every reading is in the past.
function pastMidnight(daysAgo: number): number {
	const today = new Date()
	return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - daysAgo * DAY
}

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	return { ctx, org, operation, asset, caller: createCaller(ctx) }
}

describe('assetSheet', () => {
	it('a Trajet across midnight is listed whole, on the day it starts only', async () => {
		const { caller, operation, asset } = await setUp()
		const midnight = pastMidnight(2)
		const end = await insertDrive({
			operationId: operation.id,
			assetId: asset.id,
			from: midnight - 10 * MINUTE,
			minutes: 20,
		})
		const input = { operationId: operation.id, assetId: asset.id }

		const dayBefore = await caller.assetSheet.listTrips({
			...input,
			// ISO strings, as a browser sends them (no data transformer).
			since: new Date(midnight - DAY).toISOString() as unknown as Date,
			until: new Date(midnight).toISOString() as unknown as Date,
		})
		expect(dayBefore.trips).toHaveLength(1)
		expect(dayBefore.trips[0]).toMatchObject({
			startedAt: new Date(midnight - 10 * MINUTE),
			endedAt: new Date(end),
			destination: null,
			planned: null,
		})
		expect(dayBefore.trips[0]?.distanceMeters).toBeGreaterThan(11_500)
		// « Jour précédent » only while the Moyen reported before the window.
		expect(dayBefore.hasEarlier).toBe(false)

		const dayAfter = await caller.assetSheet.listTrips({
			...input,
			since: new Date(midnight),
			until: new Date(midnight + DAY),
		})
		expect(dayAfter.trips).toEqual([])
		expect(dayAfter.hasEarlier).toBe(true)
	})

	it('refuses a window over 24 hours', async () => {
		const { caller, operation, asset } = await setUp()
		const now = Date.now()
		await expect(
			caller.assetSheet.listTrips({
				operationId: operation.id,
				assetId: asset.id,
				since: new Date(now - DAY - MINUTE),
				until: new Date(now),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('a Dépêche without a computed itinerary has no plan; with one, its first ok route', async () => {
		const { ctx, org, caller, operation, asset } = await setUp()
		const target = await caller.asset.create({
			name: 'VSAV 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: (await caller.assetStatus.list({ operationId: operation.id })).find(
				(s) => s.code === 'active',
			)?.id as string,
		})
		const start = Date.now() - 3 * 60 * MINUTE
		const end = await insertDrive({
			operationId: operation.id,
			assetId: asset.id,
			from: start,
			minutes: 10,
		})
		const dispatchId = crypto.randomUUID()
		await db.insert(poiAssignments).values({
			id: dispatchId,
			operationId: operation.id,
			assetId: asset.id,
			targetAssetId: target.id,
			startedAt: new Date(start),
			arrivedAt: new Date(end),
			endedAt: new Date(end),
		})
		const input = { operationId: operation.id, assetId: asset.id }
		const window = { since: new Date(start - MINUTE), until: new Date(start + 60 * MINUTE) }

		const withoutRoute = await caller.assetSheet.listTrips({ ...input, ...window })
		expect(withoutRoute.trips).toHaveLength(1)
		expect(withoutRoute.trips[0]).toMatchObject({
			id: dispatchId,
			destination: { kind: 'asset', id: target.id, name: 'VSAV 2' },
			planned: null,
		})

		const routeRow = (computedAt: number, status: 'ok' | 'not_found', distanceMeters: number) => ({
			id: crypto.randomUUID(),
			poiAssignmentId: dispatchId,
			status,
			geometry:
				status === 'ok'
					? {
							type: 'LineString' as const,
							coordinates: [
								[2.35, LAT],
								[2.36, LAT],
							] as Array<[number, number]>,
						}
					: null,
			distanceMeters: status === 'ok' ? distanceMeters : null,
			durationSeconds: status === 'ok' ? 600 : null,
			profile: 'vehicle' as const,
			activeZoneIds: [],
			computedAt: new Date(computedAt),
		})
		await db
			.insert(poiAssignmentRoutes)
			.values([
				routeRow(start, 'not_found', 0),
				routeRow(start + MINUTE, 'ok', 1200),
				routeRow(start + 2 * MINUTE, 'ok', 9999),
			])

		const withRoute = await caller.assetSheet.listTrips({ ...input, ...window })
		expect(withRoute.trips[0]?.planned).toEqual({ distanceMeters: 1200, durationSeconds: 600 })

		const detail = await caller.assetSheet.getTrip({ ...input, tripId: dispatchId })
		expect(detail.plannedPath).toEqual([
			[2.35, LAT],
			[2.36, LAT],
		])
		expect(detail.path).toHaveLength(1)
		expect(detail.path[0]?.length).toBe(61)

		const last = await caller.assetSheet.lastTrip(input)
		expect(last.trip?.id).toBe(dispatchId)
	})

	it('getTrip finds an undispatched Trajet by its departure instant', async () => {
		const { caller, operation, asset } = await setUp()
		const start = Date.now() - 2 * 60 * MINUTE
		await insertDrive({ operationId: operation.id, assetId: asset.id, from: start, minutes: 120 })
		const input = { operationId: operation.id, assetId: asset.id }
		const tripId = new Date(start).toISOString()
		const detail = await caller.assetSheet.getTrip({ ...input, tripId })
		expect(detail.trip.id).toBe(tripId)
		expect(detail.path.flat().length).toBeLessThanOrEqual(500)
		expect(detail.plannedPath).toBeNull()
		await expect(
			caller.assetSheet.getTrip({ ...input, tripId: new Date(start + MINUTE).toISOString() }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('lastTrip is null for a Moyen that never reported', async () => {
		const { caller, operation, asset } = await setUp()
		await expect(
			caller.assetSheet.lastTrip({ operationId: operation.id, assetId: asset.id }),
		).resolves.toEqual({ trip: null, truncated: false })
	})

	it('refuses the Observateur, a public link and a Moyen of another Operation', async () => {
		const { ctx, org, caller, operation, asset } = await setUp()
		const input = { operationId: operation.id, assetId: asset.id }

		const { userId: observerId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(createCaller(observerCtx).assetSheet.lastTrip(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		// A Moyen of another Operation, asked for under this one.
		const other = await createOperationWithAssetAs(ctx, org.id)
		await expect(
			caller.assetSheet.lastTrip({ operationId: operation.id, assetId: other.asset.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		// A public link exists on TRAINING Operations only.
		const training = await caller.operation.create({
			name: 'Exercice fiche',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const link = await caller.operationPublicLink.create({
			operationId: training.id,
			label: 'Mairie',
		})
		const sessionId = crypto.randomUUID()
		await db.insert(sessions).values({
			id: sessionId,
			token: crypto.randomUUID(),
			userId: link.serviceUserId,
			expiresAt: new Date(Date.now() + 60_000),
			createdAt: new Date(),
			updatedAt: new Date(),
		})
		const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId))
		const [user] = await db.select().from(users).where(eq(users.id, link.serviceUserId))
		const visitorCtx: Context = {
			session: { session: session as unknown as Session, user: user as unknown as User },
		}
		const trainingAsset = await caller.asset.create({
			name: 'Binôme 1',
			assetTypeId: await defaultAssetTypeId(ctx, training.id),
			organizationId: org.id,
			operationId: training.id,
			statusId: (await caller.assetStatus.list({ operationId: training.id })).find(
				(s) => s.code === 'active',
			)?.id as string,
		})
		await expect(
			createCaller(visitorCtx).assetSheet.listTrips({
				operationId: training.id,
				assetId: trainingAsset.id,
				since: new Date(Date.now() - DAY),
				until: new Date(),
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
