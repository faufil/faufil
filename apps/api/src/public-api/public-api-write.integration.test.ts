// Writing layers through `/v1` end to end on PostgreSQL, with tokens
// from the real OAuth flow: a layer and an object created, changed and deleted, a file
// imported in two steps, and every refusal.
import { db, eq, logEntries, operationMembers, pool, users } from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	waitFor,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type Person, authorizeApplication, createPerson } from '../application-oauth-test-helpers'
import { app } from '../index'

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

async function seedOperation(person: Person) {
	const ctx = await contextOf(person)
	const organization = await createOrganizationAs(ctx)
	const { operation } = await createOperationWithAssetAs(ctx, organization.id)
	return operation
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

async function upload(path: string, token: string, file: File) {
	const form = new FormData()
	form.append('file', file)
	const response = await app.request(`/v1${path}`, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}` },
		body: form,
	})
	return { status: response.status, body: (await response.json()) as Body }
}

const square = {
	type: 'FeatureCollection',
	features: [1, 2, 3].map((n) => ({
		type: 'Feature',
		properties: { nom: `Point ${n}` },
		geometry: { type: 'Point', coordinates: [5.3 + n / 100, 44.7] },
	})),
}
const geojsonFile = () =>
	new File([JSON.stringify(square)], 'points.geojson', { type: 'application/geo+json' })

let person: Person
let token: string
let operationId: string

beforeAll(async () => {
	person = await createPerson()
	operationId = (await seedOperation(person)).id
	token = (await authorizeApplication(person)).tokens.access_token
}, 30_000)

// The Journal is written after the answer: wait for the entry.
async function journalEntry(code: string, targetId: string) {
	return waitFor(async () => {
		const rows = await db.select().from(logEntries).where(eq(logEntries.operationId, operationId))
		return rows.find((row) => row.code === code && row.targetId === targetId)
	})
}

describe('/v1 layer writes', () => {
	it('creates a layer, adds an object, changes it and deletes it', async () => {
		const ops = `/operations/${operationId}/layers`
		const created = await call('POST', ops, token, { name: 'Secteurs QGIS', color: '#ff0000' })
		expect(created.status).toBe(200)
		const layer = created.body.layer
		expect(layer).toMatchObject({ name: 'Secteurs QGIS', color: '#ff0000', parentLayerId: null })
		expect(layer).not.toHaveProperty('operationId')

		const child = await call('POST', ops, token, { name: 'Sous-secteur' })
		const moved = await call('PATCH', `${ops}/${child.body.layer.id}`, token, {
			name: 'Sous-secteur A',
			parentLayerId: layer.id,
		})
		expect(moved.status).toBe(200)
		expect(moved.body.layer).toMatchObject({ name: 'Sous-secteur A', parentLayerId: layer.id })

		const features = `${ops}/${layer.id}/features`
		const point = { type: 'Point', coordinates: [5.37, 44.75] }
		const added = await call('POST', features, token, { geometry: point, name: 'RV1' })
		expect(added.status).toBe(200)
		const feature = added.body.feature
		expect(feature).toMatchObject({ layerId: layer.id, name: 'RV1', geometry: point })

		const changed = await call('PATCH', `${features}/${feature.id}`, token, {
			name: 'RV2',
			properties: { code: 'B' },
		})
		expect(changed.status).toBe(200)
		expect(changed.body.feature).toMatchObject({ name: 'RV2', properties: { code: 'B' } })

		const removed = await call('DELETE', `${features}/${feature.id}`, token)
		expect(removed).toEqual({ status: 200, body: { deleted: { featureId: feature.id } } })

		const tree = await call('GET', ops, token)
		expect(tree.body.features.map((f: { id: string }) => f.id)).not.toContain(feature.id)

		const deleted = await call('DELETE', `${ops}/${layer.id}`, token)
		expect(deleted).toEqual({
			status: 200,
			body: { deleted: { layers: 1, features: 0, sources: 0 } },
		})
	})

	it("writes the Journal in the person's name", async () => {
		const ops = `/operations/${operationId}/layers`
		const { body } = await call('POST', ops, token, { name: 'Calque du Journal' })
		const entry = await journalEntry('LAYER_CREATED', body.layer.id)
		// Same as from the App Coordination: the author is the person, shown by name.
		expect(entry.authorId).toBe(person.userId)
	})

	it('imports a file in two steps, then lists the objects', async () => {
		const sent = await upload(`/operations/${operationId}/layer-imports`, token, geojsonFile())
		expect(sent.status).toBe(200)
		expect(sent.body.summary).toMatchObject({
			format: 'geojson',
			featureCount: 3,
			asLinkedLayer: false,
		})

		const committed = await call(
			'POST',
			`/operations/${operationId}/layer-imports/${sent.body.stageId}/commit`,
			token,
			{ name: 'Points importés' },
		)
		expect(committed.status).toBe(200)
		expect(committed.body.result).toMatchObject({ kind: 'features', created: 3, skipped: 0 })

		const tree = await call('GET', `/operations/${operationId}/layers`, token)
		const imported = tree.body.features.filter(
			(f: { layerId: string }) => f.layerId === committed.body.result.layerId,
		)
		expect(imported).toHaveLength(3)

		const again = await call(
			'POST',
			`/operations/${operationId}/layer-imports/${sent.body.stageId}/commit`,
			token,
			{ name: 'Encore' },
		)
		expect(again.status).toBe(404)
		expect(again.body).toMatchObject({ code: 'NOT_FOUND', reason: 'stage-expired' })
	})

	it('an unreadable file answers 422 with its reason', async () => {
		const file = new File(['not json'], 'broken.geojson')
		const sent = await upload(`/operations/${operationId}/layer-imports`, token, file)
		expect(sent.status).toBe(422)
		expect(sent.body).toMatchObject({ code: 'UNPROCESSABLE_CONTENT', reason: 'unreadable' })
	})
})

describe('/v1 layer write refusals', () => {
	let layerId: string
	let featureId: string

	beforeAll(async () => {
		const caller = createCaller(await contextOf(person))
		const layer = await caller.layer.create({ operationId, name: 'Cible' })
		const feature = await caller.layer.createFeature({
			layerId: layer.id,
			geometry: { type: 'Point', coordinates: [5.37, 44.75] },
		})
		layerId = layer.id
		featureId = feature.id
	})

	// Every write route, with a body each one accepts.
	function writes(stageId = crypto.randomUUID()) {
		const layer = `/operations/${operationId}/layers/${layerId}`
		const geometry = { type: 'Point', coordinates: [5, 44] }
		return [
			['POST', `/operations/${operationId}/layers`, { name: 'X' }],
			['PATCH', layer, { name: 'Y' }],
			['DELETE', layer, undefined],
			['POST', `${layer}/features`, { geometry }],
			['PATCH', `${layer}/features/${featureId}`, { name: 'Z' }],
			['DELETE', `${layer}/features/${featureId}`, undefined],
			['POST', `/operations/${operationId}/layer-imports/${stageId}/commit`, { name: 'W' }],
		] as const
	}

	async function member(role: 'EDITOR' | 'OBSERVER') {
		const someone = await createPerson()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId,
			userId: someone.userId,
			organizationId: null,
			role,
		})
		return someone
	}

	it('403 on every write route with layers:read only, even for an Editor', async () => {
		const { tokens } = await authorizeApplication(await member('EDITOR'), 'layers:read')
		for (const [method, path, body] of writes()) {
			const refused = await call(method, path, tokens.access_token, body)
			expect(refused.status, `${method} ${path}`).toBe(403)
			expect(refused.body).toEqual({
				code: 'FORBIDDEN',
				message: 'Missing permission: layers:write.',
			})
		}
		const sent = await upload(
			`/operations/${operationId}/layer-imports`,
			tokens.access_token,
			geojsonFile(),
		)
		expect(sent).toEqual({
			status: 403,
			body: { code: 'FORBIDDEN', message: 'Missing permission: layers:write.' },
		})
	})

	it('403 for an Observer, even with layers:write', async () => {
		const { tokens } = await authorizeApplication(await member('OBSERVER'))
		for (const [method, path, body] of writes()) {
			const refused = await call(method, path, tokens.access_token, body)
			expect(refused.status, `${method} ${path}`).toBe(403)
			expect(Object.keys(refused.body).sort()).toEqual(['code', 'message'])
		}
		const sent = await upload(
			`/operations/${operationId}/layer-imports`,
			tokens.access_token,
			geojsonFile(),
		)
		expect(sent.status).toBe(403)
		// Still readable: the role allows it.
		expect(
			(await call('GET', `/operations/${operationId}/layers`, tokens.access_token)).status,
		).toBe(200)
	})

	it('404 for a layer or an object of another Operation than the address', async () => {
		const other = (await seedOperation(person)).id
		const elsewhere = `/operations/${other}/layers/${layerId}`
		const refused = [
			['PATCH', elsewhere, { name: 'Y' }],
			['DELETE', elsewhere, undefined],
			['POST', `${elsewhere}/features`, { geometry: { type: 'Point', coordinates: [5, 44] } }],
			['PATCH', `${elsewhere}/features/${featureId}`, { name: 'Z' }],
			['DELETE', `${elsewhere}/features/${featureId}`, undefined],
			['POST', `/operations/${other}/layers`, { name: 'X', parentLayerId: layerId }],
		] as const
		for (const [method, path, body] of refused) {
			const result = await call(method, path, token, body)
			expect(result.status, `${method} ${path}`).toBe(404)
			expect(result.body.code).toBe('NOT_FOUND')
		}

		// An object under the wrong layer of the right Operation.
		const caller = createCaller(await contextOf(person))
		const sibling = await caller.layer.create({ operationId, name: 'Voisin' })
		const wrongLayer = `/operations/${operationId}/layers/${sibling.id}/features/${featureId}`
		expect((await call('PATCH', wrongLayer, token, { name: 'Z' })).status).toBe(404)

		// The layer is untouched.
		const tree = await call('GET', `/operations/${operationId}/layers`, token)
		expect(tree.body.layers.find((l: { id: string }) => l.id === layerId)?.name).toBe('Cible')
	})
})

describe('/api/layer-import is unchanged', () => {
	it('still refuses a call without a session, and an Application token', async () => {
		const form = new FormData()
		form.append('operationId', operationId)
		form.append('file', geojsonFile())
		const anonymous = await app.request('/api/layer-import/summary', { method: 'POST', body: form })
		expect(anonymous.status).toBe(401)
		const withToken = await app.request('/api/layer-import/commit', {
			method: 'POST',
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify({ operationId, stageId: crypto.randomUUID(), name: 'X' }),
		})
		expect(withToken.status).toBe(401)
	})
})
