// `/v1` end to end on PostgreSQL, with tokens from the real OAuth flow
// (sign-in with the code, consent, code, token): every route, and every refusal.
import {
	assetPositionHistory,
	assetPositions,
	auth,
	db,
	eq,
	pool,
	revokeApplicationAccess,
	users,
} from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
	CLIENT_ID,
	PASSWORD,
	type Person,
	authorizeApplication,
	createPerson,
} from '../application-oauth-test-helpers'
import { app } from '../index'
import { PUBLIC_API_CALLS_PER_MINUTE } from './index'

afterAll(async () => {
	await pool.end()
})

// The person's own in-process context, to seed their Operation.
async function contextOf(person: Person): Promise<Context> {
	const [user] = await db.select().from(users).where(eq(users.id, person.userId))
	if (!user) throw new Error('no user')
	const now = new Date()
	const session = {
		id: `seed-${user.id}`,
		token: '',
		userId: user.id,
		createdAt: now,
		updatedAt: now,
		expiresAt: now,
	}
	return { session: { session, user } }
}

async function seedOperation(person: Person) {
	const ctx = await contextOf(person)
	const caller = createCaller(ctx)
	const organization = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, organization.id)
	const layer = await caller.layer.create({ operationId: operation.id, name: 'Secteurs' })
	const feature = await caller.layer.createFeature({
		layerId: layer.id,
		geometry: { type: 'Point', coordinates: [5.37, 44.75] },
		name: 'Point de rendez-vous',
		properties: { code: 'RV1' },
	})
	const poi = await caller.poi.create({
		operationId: operation.id,
		name: 'Poste de secours',
		poiTypeId: await defaultPoiTypeId(ctx, operation.id),
		lat: 44.75,
		lon: 5.37,
	})
	const ring: [number, number][] = [
		[5.3, 44.7],
		[5.4, 44.7],
		[5.4, 44.8],
		[5.3, 44.7],
	]
	const zone = await caller.zone.create({
		operationId: operation.id,
		name: 'Falaise',
		zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
		geometry: { type: 'Polygon', coordinates: [ring] },
	})
	const capturedAt = new Date(Date.now() - 60_000)
	await db.insert(assetPositions).values({
		assetId: asset.id,
		operationId: operation.id,
		lat: 44.75,
		lon: 5.37,
		lastCapturedAt: capturedAt,
	})
	await db.insert(assetPositionHistory).values({
		id: crypto.randomUUID(),
		assetId: asset.id,
		operationId: operation.id,
		lat: 44.75,
		lon: 5.37,
		capturedAt,
	})
	return { operation, asset, layer, feature, poi, zone }
}

// biome-ignore lint/suspicious/noExplicitAny: JSON bodies, read by the assertions.
type Body = Record<string, any>

async function get(path: string, headers: Record<string, string> = {}) {
	const response = await app.request(`/v1${path}`, { headers })
	return { response, status: response.status, body: (await response.json()) as Body }
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` })

let person: Person
let token: string
let seeded: Awaited<ReturnType<typeof seedOperation>>

beforeAll(async () => {
	person = await createPerson()
	seeded = await seedOperation(person)
	token = (await authorizeApplication(person)).tokens.access_token
}, 30_000)

describe('/v1 with a token from the OAuth flow', () => {
	it('GET /me: the person and the permissions', async () => {
		const { status, body } = await get('/me', bearer(token))
		expect(status).toBe(200)
		expect(body).toEqual({
			user: { id: person.userId, name: 'Application OAuth Test', email: person.email },
			applicationId: CLIENT_ID,
			permissions: [
				'operations:read',
				'layers:read',
				'layers:write',
				'positions:read',
				'places:read',
			],
		})
	})

	it('GET /operations: each Operation with the role of the person', async () => {
		const { status, body } = await get('/operations', bearer(token))
		expect(status).toBe(200)
		const operation = body.operations.find((o: { id: string }) => o.id === seeded.operation.id)
		expect(operation).toMatchObject({ name: 'Position Test Op', role: 'ADMIN' })
		expect(Object.keys(operation).sort()).toEqual(
			[
				'activatedAt',
				'closedAt',
				'createdAt',
				'id',
				'name',
				'perimeter',
				'plannedEndAt',
				'role',
				'status',
				'type',
				'updatedAt',
			].sort(),
		)
	})

	it('GET /operations/{id}/layers: every object with its id and full content', async () => {
		const { status, body } = await get(`/operations/${seeded.operation.id}/layers`, bearer(token))
		expect(status).toBe(200)
		expect(body.layers.map((l: { id: string }) => l.id)).toContain(seeded.layer.id)
		const feature = body.features.find((f: { id: string }) => f.id === seeded.feature.id)
		expect(feature).toEqual({
			id: seeded.feature.id,
			layerId: seeded.layer.id,
			geometry: { type: 'Point', coordinates: [5.37, 44.75] },
			name: 'Point de rendez-vous',
			description: '',
			properties: { code: 'RV1' },
			color: null,
			strokeWidth: null,
			fillOpacity: null,
			position: seeded.feature.position,
			createdAt: seeded.feature.createdAt.toISOString(),
			updatedAt: seeded.feature.updatedAt.toISOString(),
		})
		expect(body.links).toEqual([])
	})

	it('GET /operations/{id}/positions and /positions/history', async () => {
		const id = seeded.operation.id
		const current = await get(`/operations/${id}/positions`, bearer(token))
		expect(current.status).toBe(200)
		expect(current.body.positions).toEqual([
			expect.objectContaining({ assetId: seeded.asset.id, assetName: 'Ambulance 1', lat: 44.75 }),
		])
		expect(current.body.positions[0]).not.toHaveProperty('operationId')

		const since = new Date(Date.now() - 3_600_000).toISOString()
		const query = new URLSearchParams({ assetId: seeded.asset.id, since })
		const history = await get(`/operations/${id}/positions/history?${query}`, bearer(token))
		expect(history.status).toBe(200)
		expect(history.body).toMatchObject({ truncated: false, points: [{ assetId: seeded.asset.id }] })
	})

	it('GET /operations/{id}/pois and /zones, with their types', async () => {
		const id = seeded.operation.id
		const pois = await get(`/operations/${id}/pois`, bearer(token))
		expect(pois.status).toBe(200)
		expect(pois.body.pois).toEqual([
			expect.objectContaining({ id: seeded.poi.id, name: 'Poste de secours' }),
		])
		expect(pois.body.pois[0]).not.toHaveProperty('createdByUserId')
		expect(pois.body.types.length).toBeGreaterThan(0)

		const zones = await get(`/operations/${id}/zones`, bearer(token))
		expect(zones.status).toBe(200)
		expect(zones.body.zones).toEqual([
			expect.objectContaining({ id: seeded.zone.id, name: 'Falaise' }),
		])
		expect(zones.body.types.length).toBeGreaterThan(0)
	})

	it('GET /openapi.json is public', async () => {
		const { status, body } = await get('/openapi.json')
		expect(status).toBe(200)
		expect(Object.keys(body.paths)).toContain('/operations/{id}/layers')
	})
})

describe('/v1 refusals', () => {
	it('401 without a valid token, a session cookie or bearer included', async () => {
		const email = `public-api-${crypto.randomUUID()}@example.test`
		const signUp = await auth.api.signUpEmail({
			body: { email, password: PASSWORD, name: 'Session' },
		})
		const refused: Record<string, string>[] = [
			{},
			bearer('fat_unknown'),
			bearer(signUp.token ?? ''),
			{ cookie: `better-auth.session_token=${signUp.token ?? ''}` },
		]
		for (const headers of refused) {
			const { status, body } = await get('/me', headers)
			expect(status).toBe(401)
			expect(body).toEqual({ code: 'UNAUTHORIZED', message: 'A valid access token is required.' })
		}
	})

	it('403 without the permission', async () => {
		const other = await createPerson()
		const { tokens } = await authorizeApplication(other, 'operations:read')
		const { status, body } = await get(
			`/operations/${seeded.operation.id}/pois`,
			bearer(tokens.access_token),
		)
		expect(status).toBe(403)
		expect(body).toEqual({ code: 'FORBIDDEN', message: 'Missing permission: places:read.' })
	})

	it('403 without a role in the Operation, even with the permission', async () => {
		const outsider = await createPerson()
		const { tokens } = await authorizeApplication(outsider)
		for (const path of ['layers', 'positions', 'pois', 'zones']) {
			const { status, body } = await get(
				`/operations/${seeded.operation.id}/${path}`,
				bearer(tokens.access_token),
			)
			expect(status, path).toBe(403)
			expect(Object.keys(body).sort()).toEqual(['code', 'message'])
		}
	})

	it('400 on a bad input, as { code, message }', async () => {
		const { status, body } = await get('/operations/not-an-id/pois', bearer(token))
		expect(status).toBe(400)
		expect(body.code).toBe('BAD_REQUEST')
		expect(Object.keys(body).sort()).toEqual(['code', 'message'])
	})

	it(`429 after ${PUBLIC_API_CALLS_PER_MINUTE} calls a minute, with Retry-After`, async () => {
		const { tokens } = await authorizeApplication(await createPerson())
		for (let call = 0; call < PUBLIC_API_CALLS_PER_MINUTE; call++) {
			expect((await app.request('/v1/me', { headers: bearer(tokens.access_token) })).status).toBe(
				200,
			)
		}
		const { response, status, body } = await get('/me', bearer(tokens.access_token))
		expect(status).toBe(429)
		expect(body.code).toBe('TOO_MANY_REQUESTS')
		expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0)
	}, 60_000)

	it('a withdrawn access refuses the token at the next call', async () => {
		const withdrawn = await createPerson()
		const { tokens } = await authorizeApplication(withdrawn)
		expect((await get('/me', bearer(tokens.access_token))).status).toBe(200)
		await revokeApplicationAccess(withdrawn.userId, CLIENT_ID)
		expect((await get('/me', bearer(tokens.access_token))).status).toBe(401)
	})

	it('CORS: any site, never with credentials', async () => {
		const response = await app.request('/v1/me', { headers: { origin: 'https://elsewhere.test' } })
		expect(response.headers.get('access-control-allow-origin')).toBe('*')
		expect(response.headers.get('access-control-allow-credentials')).toBeNull()
	})
})
