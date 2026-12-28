// -§6: the places of a dispersed crew reach the App Coordination, on the
// first load and live, and never the App Terrain. Readings straight in `positions`, then
// the real recompute, as in `dispersed-crew.integration.test.ts`.
import { db, eq, operationMembers, pool, positions, users } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { afterAll, describe, expect, it } from 'vitest'

import { recomputeAssetPosition } from './realtime'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	nextEventOfType,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const ORIGIN = { lat: 44.75, lon: 5.37 }
const METERS_PER_DEGREE_LAT = 111_320
// A point `meters` north of the origin.
const north = (meters: number) => ({
	lat: ORIGIN.lat + meters / METERS_PER_DEGREE_LAT,
	lon: ORIGIN.lon,
})

async function crewOf(names: Array<string>) {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const userIds = [userId]
	for (let i = 1; i < names.length; i += 1) {
		const other = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: other.userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		userIds.push(other.userId)
	}
	for (const [i, id] of userIds.entries()) {
		await db.update(users).set({ name: names[i] }).where(eq(users.id, id))
		await caller.assignment.assign({ operationId: operation.id, userId: id, assetId: asset.id })
	}
	return { caller, operation, asset, userIds }
}

type Crew = Awaited<ReturnType<typeof crewOf>>

// One reading per person, `metersApart` from each other along a line, all at the same time.
async function spread(crew: Crew, metersApart: number) {
	const capturedAt = new Date()
	const rows = crew.userIds.map((userId, i) => ({
		id: generateId(),
		operationId: crew.operation.id,
		assetId: crew.asset.id,
		userId,
		trackerId: null,
		...north(i * metersApart),
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt,
	}))
	await db.insert(positions).values(rows)
	const last = rows[rows.length - 1]
	await recomputeAssetPosition(crew.asset.id, crew.operation.id, {
		batch: { emitterUserId: last.userId, emitterTrackerId: null, readings: [last] },
	})
}

describe('places of a dispersed crew', () => {
	it('lists each place, named, on the first load', async () => {
		const crew = await crewOf(['Léa Martin', 'Tom Roux', 'Jean Blanc'])
		await spread(crew, 600)

		const [row] = await crew.caller.position.listCurrent({ operationId: crew.operation.id })
		expect(row?.places.map((place) => place.name).sort()).toEqual([
			'Jean Blanc',
			'Léa Martin',
			'Tom Roux',
		])
		expect(row?.places.every((place) => place.kind === 'user' && !place.muted)).toBe(true)
	})

	it('follows the crew: wider at each reading, none once it is back together', async () => {
		const crew = await crewOf(['Léa Martin', 'Tom Roux', 'Jean Blanc'])
		const span = async () => {
			const [row] = await crew.caller.position.listCurrent({ operationId: crew.operation.id })
			const lats = row?.places.map((place) => place.lat) ?? []
			return lats.length === 0 ? 0 : Math.max(...lats) - Math.min(...lats)
		}
		await spread(crew, 300)
		const first = await span()
		await spread(crew, 900)
		expect(await span()).toBeGreaterThan(first)
		await spread(crew, 5)
		expect(await span()).toBe(0)
	})

	it('lists no place while the crew is gathered', async () => {
		const crew = await crewOf(['Léa Martin', 'Tom Roux'])
		await spread(crew, 5)

		const [row] = await crew.caller.position.listCurrent({ operationId: crew.operation.id })
		expect(row?.places).toEqual([])
	})

	it('sends the places live to the App Coordination, none to the App Terrain', async () => {
		const crew = await crewOf(['Léa Martin', 'Tom Roux', 'Jean Blanc'])
		const pc = (await crew.caller.realtime.subscribe({ operationId: crew.operation.id }))[
			Symbol.asyncIterator
		]()
		const field = (await crew.caller.realtime.subscribeField({ operationId: crew.operation.id }))[
			Symbol.asyncIterator
		]()
		const pcEvent = nextEventOfType(pc, 'asset.position.updated')
		const fieldEvent = nextEventOfType(field, 'asset.position.updated')

		await spread(crew, 600)

		expect((await pcEvent).places).toHaveLength(3)
		expect((await fieldEvent).places).toEqual([])
		await pc.return?.()
		await field.return?.()
	})

	it('refuses a user with no role in the Operation', async () => {
		const crew = await crewOf(['Léa Martin', 'Tom Roux'])
		const outsider = await signUpAndAuthenticate()
		await expect(
			createCaller(outsider.ctx).position.listCurrent({ operationId: crew.operation.id }),
		).rejects.toBeInstanceOf(TRPCError)
	})
})
