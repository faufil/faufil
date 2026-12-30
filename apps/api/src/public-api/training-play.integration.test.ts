// An Application makes the characters of its training Operation act through
// `/v1`, end to end on PostgreSQL. Each gesture is checked where the App Coordination reads
// it, with the person's own procedures.
import {
	assets,
	db,
	eq,
	oauthClients,
	operations,
	organizations,
	pool,
	positions,
	revokeApplicationAccess,
	trainingOperations,
	users,
} from '@faufil/db'
import { QGIS_APPLICATION_CLIENT_ID } from '@faufil/domain'
import type { Context } from '@faufil/shared'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
	ALL_SCOPES,
	type Person,
	authorizeApplication,
	createPerson,
} from '../application-oauth-test-helpers'
import { app } from '../index'

// The QGIS client does not ask for `training:write`; in this test database it may.
beforeAll(async () => {
	const [client] = await db
		.select({ scopes: oauthClients.scopes })
		.from(oauthClients)
		.where(eq(oauthClients.clientId, QGIS_APPLICATION_CLIENT_ID))
	await db
		.update(oauthClients)
		.set({ scopes: [...new Set([...(client?.scopes ?? []), 'training:write'])] })
		.where(eq(oauthClients.clientId, QGIS_APPLICATION_CLIENT_ID))
})

// The scope stays: the other file that grants it may still be running.
afterAll(async () => {
	await pool.end()
})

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

// biome-ignore lint/suspicious/noExplicitAny: JSON bodies, read by the assertions.
type Body = Record<string, any>

async function call(method: string, path: string, token: string, body?: unknown) {
	const headers: Record<string, string> = { authorization: `Bearer ${token}` }
	if (body !== undefined) headers['content-type'] = 'application/json'
	const response = await app.request(`/v1${path}`, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	})
	return { status: response.status, body: (await response.json()) as Body }
}

const scenario = (organizationId: string) => ({
	organizationId,
	name: 'Recherche en forêt',
	settings: { sosEnabled: true, soloOutingEnabled: true },
	assetTypes: [{ key: 'pied', name: 'Équipe à pied', profile: 'pedestrian', icon: 'Footprints' }],
	poiTypes: [{ key: 'rv', name: 'Point de rendez-vous', icon: 'Flag', color: '#00aa00' }],
	teams: [{ key: 'alpha', name: 'Alpha' }],
	assets: [{ key: 'a1', name: 'Alpha 1', type: 'pied', team: 'alpha' }],
	pois: [{ name: 'RV1', type: 'rv', lat: 44.705, lon: 5.305 }],
	characters: [{ key: 'lea', name: 'Léa', asset: 'a1' }],
})

// A trainer, their training Operation, its character Léa on Alpha 1.
async function training() {
	const person = await createPerson()
	const ctx = await contextOf(person)
	const organization = await createOrganizationAs(ctx)
	const token = (await authorizeApplication(person, `${ALL_SCOPES} training:write`)).tokens
		.access_token
	const created = await call('POST', '/training-operations', token, scenario(organization.id))
	expect(created.status).toBe(200)
	const operationId: string = created.body.operation.id
	const lea: string = created.body.characters.lea
	const assetId: string = created.body.assets.a1
	const poiId: string = created.body.pois[0]
	const act = (action: Body, characterId = lea, id = operationId) =>
		call('POST', `/training-operations/${id}/characters/${characterId}/actions`, token, {
			action,
		})
	return { person, ctx, organization, token, operationId, lea, assetId, poiId, act }
}

const reading = (minutesAgo: number, lat: number) => ({
	lat,
	lon: 5.305,
	accuracy: 8,
	capturedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
})

describe('/v1 training characters', () => {
	// The Operation opens at its creation: a position dated before is ignored, as for any source.
	it('moves the asset, and positions dated back enter its trail from the opening on', async () => {
		const { ctx, operationId, assetId, act } = await training()
		await db
			.update(operations)
			.set({ activatedAt: new Date(Date.now() - 20 * 60_000) })
			.where(eq(operations.id, operationId))
		const sent = await act({
			type: 'positions',
			readings: [reading(30, 44.69), reading(10, 44.7), reading(0, 44.71)],
		})
		expect(sent.status).toBe(200)
		expect(sent.body).toEqual({ id: null })

		// The raw readings, the Trace's source (the trail itself is recomputed asynchronously).
		const rows = await db
			.select({ lat: positions.lat, capturedAt: positions.capturedAt })
			.from(positions)
			.where(eq(positions.assetId, assetId))
			.orderBy(positions.capturedAt)
		expect(rows.map((row) => row.lat)).toEqual([44.7, 44.71])
		expect(Date.now() - (rows[0]?.capturedAt.getTime() ?? 0)).toBeGreaterThan(9 * 60_000)

		// The asset's Trace and its position on the App Coordination map, once recomputed.
		const caller = createCaller(ctx)
		const since = new Date(Date.now() - 15 * 60_000)
		await expect
			.poll(async () => {
				const trail = await caller.position.listHistory({ operationId, assetId, since })
				return trail.points.map((point) => point.lat)
			})
			.toEqual([44.7, 44.71])
		await expect
			.poll(async () => {
				const current = await caller.position.listCurrent({ operationId })
				return current.find((row) => row.assetId === assetId)?.lat
			})
			.toBe(44.71)
	}, 60_000)

	it('writes a Message the App Coordination reads in the thread, from the character', async () => {
		const { ctx, operationId, lea, act } = await training()
		const sent = await act({ type: 'message', to: 'operation', text: 'Arrivés au RV1' })
		expect(sent.status).toBe(200)

		const thread = await createCaller(ctx).message.list({
			operationId,
			kind: 'target',
			targetType: 'operation',
		})
		expect(thread.find((message) => message.id === sent.body.id)).toMatchObject({
			text: 'Arrivés au RV1',
			authorId: lea,
		})
	}, 60_000)

	it('raises a SOS the App Coordination sees open, then lifts it', async () => {
		const { ctx, operationId, lea, act } = await training()
		const raised = await act({ type: 'raiseSos' })
		expect(raised.status).toBe(200)
		const caller = createCaller(ctx)
		const open = await caller.alert.listForOperation({ operationId })
		expect(open.find((alert) => alert.id === raised.body.id)).toMatchObject({
			userId: lea,
			cause: 'sos',
			state: 'open',
		})

		expect((await act({ type: 'liftSos', alertId: raised.body.id })).status).toBe(200)
		const after = await caller.alert.listForOperation({ operationId })
		expect(after.find((alert) => alert.id === raised.body.id)?.state).toBe('closed')
	}, 60_000)

	it('changes the status of its asset', async () => {
		const { ctx, operationId, assetId, act } = await training()
		const statuses = await createCaller(ctx).assetStatus.list({ operationId })
		const [asset] = await db.select().from(assets).where(eq(assets.id, assetId))
		const other = statuses.find((status) => status.id !== asset?.statusId)
		if (!other) throw new Error('one status only')

		expect((await act({ type: 'setStatus', statusId: other.id })).status).toBe(200)
		const after = await createCaller(ctx).asset.list({ operationId })
		expect(after.find((row) => row.id === assetId)?.statusId).toBe(other.id)
	}, 60_000)

	it('accepts a Dispatch made in the App Coordination, then arrives', async () => {
		const { ctx, operationId, assetId, poiId, act } = await training()
		const caller = createCaller(ctx)
		const dispatch = await caller.poiAssignment.assign({ assetId, poiId })

		expect((await act({ type: 'acceptDispatch', dispatchId: dispatch.id })).status).toBe(200)
		const accepted = await caller.poiAssignment.listActive({ operationId })
		expect(accepted.find((row) => row.id === dispatch.id)?.acknowledgedAt).not.toBeNull()

		expect((await act({ type: 'arrive', dispatchId: dispatch.id })).status).toBe(200)
		const [arrived] = await caller.poiAssignment.listForPoi({ poiId })
		expect(arrived?.arrivedAt).not.toBeNull()
	}, 60_000)

	it('starts a solo outing, checks in and ends it', async () => {
		const { ctx, operationId, act } = await training()
		const started = await act({ type: 'startSoloOuting', plannedDurationMinutes: 60 })
		expect(started.status).toBe(200)
		const caller = createCaller(ctx)
		const active = await caller.soloOuting.listActive({ operationId })
		expect(active.map((outing) => outing.id)).toEqual([started.body.id])

		const [before] = active
		expect((await act({ type: 'checkIn', soloOutingId: started.body.id })).status).toBe(200)
		const [checked] = await caller.soloOuting.listActive({ operationId })
		expect(checked?.lastCheckInAt).not.toBeNull()
		expect(checked?.lastCheckInAt).not.toEqual(before?.lastCheckInAt)
		expect((await act({ type: 'endSoloOuting', soloOutingId: started.body.id })).status).toBe(200)
		expect(await caller.soloOuting.listActive({ operationId })).toHaveLength(0)
	}, 60_000)

	it('shows in `state` what the person did in the App Coordination', async () => {
		const { ctx, token, operationId, lea, assetId, poiId, act } = await training()
		await act({ type: 'positions', readings: [reading(0, 44.7)] })
		const raised = await act({ type: 'raiseSos' })
		const caller = createCaller(ctx)
		await caller.alert.acknowledge({ id: raised.body.id })
		const dispatch = await caller.poiAssignment.assign({ assetId, poiId })
		const message = await caller.message.send({
			operationId,
			targetType: 'asset',
			targetAssetId: assetId,
			text: 'Rejoignez le RV1',
		})

		const state = await call('GET', `/training-operations/${operationId}/state`, token)
		expect(state.status).toBe(200)
		expect(state.body.operation).toEqual({ id: operationId, status: 'ACTIVE' })
		expect(state.body.alerts).toEqual([
			expect.objectContaining({ id: raised.body.id, userId: lea, state: 'acknowledged' }),
		])
		expect(state.body.alerts[0].acknowledgedAt).not.toBeNull()
		expect(state.body.dispatches.map((row: Body) => row.id)).toEqual([dispatch.id])
		expect(state.body.messages[0]).toMatchObject({ id: message.id, text: 'Rejoignez le RV1' })
		expect(state.body.assets).toEqual([
			expect.objectContaining({ id: assetId, statusId: expect.any(String) }),
		])
		expect(state.body.pois.map((poi: Body) => poi.id)).toEqual([poiId])
		expect(state.body.statuses.length).toBeGreaterThan(0)
		expect(state.body.tours).toEqual(expect.any(Array))
		expect(state.body.layers.layers).toEqual(expect.any(Array))
	}, 60_000)

	it('never makes a real user act, the trainer or a member of the Operation', async () => {
		const { person, ctx, organization, operationId, act } = await training()
		const member = await createPerson()
		const [org] = await db
			.select({ authId: organizations.betterAuthOrganizationId })
			.from(organizations)
			.where(eq(organizations.id, organization.id))
		await addOrganizationMember(org?.authId ?? '', member.userId, 'MEMBER')
		await createCaller(ctx).operationMember.addExisting({ operationId, userId: member.userId })

		for (const userId of [person.userId, member.userId]) {
			const refused = await act({ type: 'raiseSos' }, userId)
			expect(refused.status).toBe(404)
		}
	}, 60_000)

	it('answers 404 for a REAL Operation, a hand-made TRAINING one and another Application’s', async () => {
		const { person, ctx, organization, token, lea, act } = await training()
		const caller = createCaller(ctx)
		const real = await caller.operation.create({
			name: 'Réelle',
			owningOrganizationId: organization.id,
			type: 'REAL',
		})
		const byHand = await caller.operation.create({
			name: 'À la main',
			owningOrganizationId: organization.id,
			type: 'TRAINING',
		})
		const otherApp = await caller.operation.create({
			name: 'Autre application',
			owningOrganizationId: organization.id,
			type: 'TRAINING',
		})
		await db.insert(trainingOperations).values({
			operationId: otherApp.id,
			clientId: 'another-application',
			createdByUserId: person.userId,
		})

		for (const { id } of [real, byHand, otherApp]) {
			expect((await act({ type: 'raiseSos' }, lea, id)).status).toBe(404)
			expect((await call('POST', `/training-operations/${id}/close`, token, {})).status).toBe(404)
			expect((await call('DELETE', `/training-operations/${id}`, token)).status).toBe(404)
			expect((await call('GET', `/training-operations/${id}/state`, token)).status).toBe(404)
			const [kept] = await db.select().from(operations).where(eq(operations.id, id))
			expect(kept?.status).not.toBe('CLOSED')
		}
	}, 60_000)

	it('refuses every gesture once the Operation is closed', async () => {
		const { token, operationId, act } = await training()
		const closed = await call('POST', `/training-operations/${operationId}/close`, token, {})
		expect(closed).toEqual({ status: 200, body: { status: 'CLOSED' } })

		expect((await act({ type: 'raiseSos' })).status).toBe(409)
		expect((await act({ type: 'positions', readings: [reading(0, 44.7)] })).status).toBe(409)
	}, 60_000)

	it('stops at the next call once the person withdraws the consent', async () => {
		const { person, act } = await training()
		await revokeApplicationAccess(person.userId, QGIS_APPLICATION_CLIENT_ID)
		expect((await act({ type: 'raiseSos' })).status).toBe(401)
	}, 60_000)

	it('deletes the Operation with its characters', async () => {
		const { token, operationId, lea } = await training()
		const deleted = await call('DELETE', `/training-operations/${operationId}`, token)
		expect(deleted).toEqual({ status: 200, body: { deleted: true } })
		expect(await db.select().from(operations).where(eq(operations.id, operationId))).toHaveLength(0)
		expect(await db.select().from(users).where(eq(users.id, lea))).toHaveLength(0)
	}, 60_000)
})
