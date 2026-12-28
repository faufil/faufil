// Creating a training Operation through `/v1` end to end on PostgreSQL,
// with tokens from the real OAuth flow: what is created, every refusal, the Personnages'
// accounts and their deletion with the Operation.
import {
	and,
	assignments,
	auth,
	count,
	db,
	eq,
	ilike,
	inArray,
	isNull,
	oauthClients,
	observeMagicLinkToken,
	observeResetPasswordUrl,
	operationMembers,
	operationOrganizations,
	operations,
	organizations,
	pool,
	trainingCharacters,
	trainingOperations,
	users,
} from '@faufil/db'
import { QGIS_APPLICATION_CLIENT_ID, generateId, trainingCharacterEmail } from '@faufil/domain'
import type { Context } from '@faufil/shared'
import { listInstanceUsers } from '@faufil/shared/src/instance-users'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
	ALL_SCOPES,
	PASSWORD,
	type Person,
	authorizeApplication,
	createPerson,
} from '../application-oauth-test-helpers'
import { app } from '../index'

const TRAINING_SCOPES = `${ALL_SCOPES} training:write`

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

async function trainer() {
	const person = await createPerson()
	const ctx = await contextOf(person)
	const organization = await createOrganizationAs(ctx)
	const token = (await authorizeApplication(person, TRAINING_SCOPES)).tokens.access_token
	return { person, ctx, organization, token }
}

const square = {
	type: 'Polygon',
	coordinates: [
		[
			[5.3, 44.7],
			[5.31, 44.7],
			[5.31, 44.71],
			[5.3, 44.7],
		],
	],
}

const scenario = (organizationId: string, tag = '') => ({
	organizationId,
	name: 'Recherche en forêt',
	settings: { sosEnabled: true, soloOutingEnabled: true },
	assetTypes: [{ key: 'pied', name: 'Équipe à pied', profile: 'pedestrian', icon: 'Footprints' }],
	poiTypes: [{ key: 'rv', name: 'Point de rendez-vous', icon: 'Flag', color: '#00aa00' }],
	zoneTypes: [
		{
			key: 'secteur',
			name: 'Secteur',
			strokeColor: '#ff0000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		},
	],
	teams: [{ key: 'alpha', name: 'Alpha' }],
	assets: [
		{ key: 'a1', name: 'Alpha 1', type: 'pied', team: 'alpha' },
		{ key: 'a2', name: 'Alpha 2', type: 'pied' },
	],
	pois: [{ name: 'RV1', type: 'rv', lat: 44.705, lon: 5.305 }],
	zones: [{ name: 'Secteur nord', type: 'secteur', geometry: square }],
	layers: [
		{
			name: 'Chemins',
			features: [{ geometry: { type: 'Point', coordinates: [5.302, 44.702] }, name: 'Cabane' }],
		},
	],
	characters: [
		{ key: 'lea', name: `Léa${tag}`, asset: 'a1' },
		{ key: 'marc', name: `Marc${tag}`, asset: 'a2' },
	],
})

// training-play creates Personnages in parallel: count only the names tagged by one test.
async function characterUserCount(tag: string) {
	const [row] = await db
		.select({ total: count() })
		.from(users)
		.where(and(ilike(users.email, '%@training.faufil.invalid'), ilike(users.name, `%${tag}`)))
	return row?.total ?? 0
}

async function operationsOf(organizationId: string) {
	return db.select().from(operations).where(eq(operations.owningOrganizationId, organizationId))
}

describe('/v1 training Operations', () => {
	it('answers 403 on both routes without training:write', async () => {
		const person = await createPerson()
		const token = (await authorizeApplication(person)).tokens.access_token
		const list = await call('GET', '/training-organizations', token)
		expect(list.status).toBe(403)
		const created = await call('POST', '/training-operations', token, scenario(crypto.randomUUID()))
		expect(created.status).toBe(403)
	}, 30_000)

	it('lists only the Organizations where the person is Admin or Editor, never TRIAL', async () => {
		const { person, organization, token } = await trainer()
		const other = await trainer()
		const [row] = await db
			.select({ authId: organizations.betterAuthOrganizationId })
			.from(organizations)
			.where(eq(organizations.id, other.organization.id))
		await addOrganizationMember(row?.authId ?? '', person.userId, 'MEMBER')
		const trial = await createOrganizationAs(await contextOf(person))
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, trial.id))

		const list = await call('GET', '/training-organizations', token)
		expect(list.status).toBe(200)
		expect(list.body.organizations.map((org: Body) => org.id)).toEqual([organization.id])
	}, 60_000)

	it('refuses a simple Member and a TRIAL Organization with a clear message', async () => {
		const { person, token } = await trainer()
		const other = await trainer()
		const [row] = await db
			.select({ authId: organizations.betterAuthOrganizationId })
			.from(organizations)
			.where(eq(organizations.id, other.organization.id))
		await addOrganizationMember(row?.authId ?? '', person.userId, 'MEMBER')
		const asMember = await call(
			'POST',
			'/training-operations',
			token,
			scenario(other.organization.id),
		)
		expect(asMember.status).toBe(403)
		expect(asMember.body.message).toMatch(/Admin or an Editor/)

		const trial = await createOrganizationAs(await contextOf(person))
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, trial.id))
		const asTrial = await call('POST', '/training-operations', token, scenario(trial.id))
		expect(asTrial.status).toBe(403)
		expect(asTrial.body.message).toMatch(/trial Organization/)
		expect(await operationsOf(trial.id)).toHaveLength(0)
	}, 60_000)

	it('creates an open TRAINING Operation with its content and characters', async () => {
		const { person, organization, token } = await trainer()

		const created = await call('POST', '/training-operations', token, scenario(organization.id))
		expect(created.status).toBe(200)
		const id = created.body.operation.id
		expect(created.body.operation.url).toMatch(new RegExp(`/operations/${id}$`))
		const [operation] = await db.select().from(operations).where(eq(operations.id, id))
		expect(operation).toMatchObject({ type: 'TRAINING', status: 'ACTIVE', sosEnabled: true })
		const [link] = await db
			.select()
			.from(trainingOperations)
			.where(eq(trainingOperations.operationId, id))
		expect(link).toMatchObject({
			clientId: QGIS_APPLICATION_CLIENT_ID,
			createdByUserId: person.userId,
		})

		const members = await db
			.select()
			.from(operationMembers)
			.where(eq(operationMembers.operationId, id))
		expect(members.find((m) => m.userId === person.userId)?.role).toBe('ADMIN')
		const lea = created.body.characters.lea
		expect(members.find((m) => m.userId === lea)?.role).toBe('MEMBER')
		const [assignment] = await db
			.select()
			.from(assignments)
			.where(and(eq(assignments.userId, lea), isNull(assignments.endedAt)))
		expect(assignment?.assetId).toBe(created.body.assets.a1)
		expect(created.body.pois).toHaveLength(1)
		expect(created.body.zones).toHaveLength(1)
		expect(created.body.layers[0].features).toHaveLength(1)

		// Personnages are not people of the instance (counters: instance-stats test).
		const directory = await listInstanceUsers({
			view: 'all',
			limit: 10,
			q: 'training.faufil.invalid',
		})
		expect(directory.rows).toHaveLength(0)
		expect(directory.viewCounts?.all).toBe(0)
	}, 60_000)

	it('keeps one open training Operation per person and Application', async () => {
		const { organization, token } = await trainer()
		const first = await call('POST', '/training-operations', token, scenario(organization.id))
		expect(first.status).toBe(200)
		const second = await call('POST', '/training-operations', token, scenario(organization.id))
		expect(second.status).toBe(409)
		expect(await operationsOf(organization.id)).toHaveLength(1)
	}, 60_000)

	it('leaves neither Operation nor account when a step fails part way', async () => {
		const { organization, token } = await trainer()
		const tag = crypto.randomUUID()
		const body = scenario(organization.id, tag)
		const before = await characterUserCount(tag)
		// A ring of three points passes the public schema; the zone procedure refuses it,
		// after the Operation, its Moyens and its characters' turn would have started.
		body.zones = [
			{
				name: 'Ouverte',
				type: 'secteur',
				geometry: { type: 'Polygon', coordinates: [square.coordinates[0].slice(0, 3)] },
			},
		]
		const failed = await call('POST', '/training-operations', token, body)
		expect(failed.status).toBe(400)
		expect(await operationsOf(organization.id)).toHaveLength(0)
		expect(await characterUserCount(tag)).toBe(before)
	}, 60_000)

	it('refuses an unknown key before creating anything', async () => {
		const { organization, token } = await trainer()
		const body = {
			...scenario(organization.id),
			characters: [{ key: 'x', name: 'X', asset: 'nope' }],
		}
		const refused = await call('POST', '/training-operations', token, body)
		expect(refused.status).toBe(400)
		expect(await operationsOf(organization.id)).toHaveLength(0)
	}, 60_000)

	it('gives a character no way to sign in, no e-mail and no other membership', async () => {
		const { ctx, organization, token } = await trainer()
		const created = await call('POST', '/training-operations', token, scenario(organization.id))
		const userId = created.body.characters.lea
		const email = trainingCharacterEmail(userId)
		const signIn = () =>
			app.request('/api/auth/sign-in/email', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, password: PASSWORD }),
			})
		expect((await signIn()).status).toBe(401)

		let magicToken = ''
		observeMagicLinkToken((info) => {
			magicToken = info.token
		})
		await auth.api.signInMagicLink({ body: { email }, headers: new Headers() }).catch(() => {})
		observeMagicLinkToken(null)
		if (magicToken) {
			await expect(
				auth.api.magicLinkVerify({ query: { token: magicToken }, headers: new Headers() }),
			).rejects.toThrow()
		}

		let resetUrl = ''
		observeResetPasswordUrl((info) => {
			resetUrl = info.url
		})
		await auth.api.requestPasswordReset({ body: { email } })
		observeResetPasswordUrl(null)
		const resetToken = resetUrl ? (new URL(resetUrl).pathname.split('/').at(-1) ?? '') : ''
		await auth.api
			.resetPassword({ body: { token: resetToken, newPassword: PASSWORD } })
			.catch(() => {})
		expect((await signIn()).status).toBe(401)

		// Not invited into another Operation, nor into an Organization.
		const caller = createCaller(ctx)
		const other = await caller.operation.create({
			name: 'Autre',
			owningOrganizationId: organization.id,
			type: 'REAL',
		})
		await expect(
			caller.operationInvitation.create({ operationId: other.id, email, role: 'ADMIN' }),
		).rejects.toThrow(/training character cannot be invited/)
		await expect(
			caller.organizationInvitation.create({
				organizationId: organization.id,
				email,
				role: 'MEMBER',
			}),
		).rejects.toThrow(/training character cannot be invited/)
		await expect(
			caller.operationMember.addExisting({ operationId: other.id, userId }),
		).rejects.toThrow()
	}, 60_000)

	it('deletes the characters with their Operation', async () => {
		const { ctx, organization, token } = await trainer()
		const created = await call('POST', '/training-operations', token, scenario(organization.id))
		const userIds = Object.values(created.body.characters) as string[]
		expect(await db.select().from(users).where(inArray(users.id, userIds))).toHaveLength(2)

		await createCaller(ctx).operation.delete({ id: created.body.operation.id })

		expect(await db.select().from(users).where(inArray(users.id, userIds))).toHaveLength(0)
		expect(
			await db.select().from(trainingCharacters).where(inArray(trainingCharacters.userId, userIds)),
		).toHaveLength(0)
	}, 60_000)

	it('deletes a shared training Operation and its characters with the Organization', async () => {
		const { ctx, organization, token } = await trainer()
		const created = await call('POST', '/training-operations', token, scenario(organization.id))
		const operationId = created.body.operation.id
		const userIds = Object.values(created.body.characters) as string[]
		const other = await trainer()
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId,
			organizationId: other.organization.id,
		})

		await createCaller(ctx).organization.delete({ id: organization.id })

		expect(await db.select().from(operations).where(eq(operations.id, operationId))).toHaveLength(0)
		expect(await db.select().from(users).where(inArray(users.id, userIds))).toHaveLength(0)
	}, 60_000)
})
