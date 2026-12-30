// La ligne `position` des Mesures du téléphone, écrite à côté de chaque
// position acceptée, pour une personne mesurée.
import { assets, auth, db, eq, phoneMeasures, pool, positions, sessions } from '@faufil/db'
import { type Context, appRouter, createCallerFactory, mqttClient } from '@faufil/shared'
import { openOperationAs } from '@faufil/shared/src/testing/opened-operation'
import type { Session, User } from 'better-auth'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Le rédacteur des mesures, remplaçable par un test : une erreur, ou une écriture qui ne
// finit jamais.
const writer = vi.hoisted(() => ({ override: null as null | (() => Promise<void>) }))
vi.mock('@faufil/shared', async (importOriginal) => {
	const actual = await importOriginal<typeof import('@faufil/shared')>()
	return {
		...actual,
		recordPositionMeasuresInBackground: (
			input: Parameters<typeof actual.recordPositionMeasuresInBackground>[0],
		) =>
			writer.override
				? actual.recordPositionMeasuresInBackground(input, writer.override)
				: actual.recordPositionMeasuresInBackground(input),
	}
})

const { app } = await import('./index')
const createCaller = createCallerFactory(appRouter)

async function assignedOperation() {
	const email = `phone-measures-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Phone Measures Test' },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	const ctx: Context = {
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
	}
	const caller = createCaller(ctx)
	const organization = await caller.organization.create({
		name: 'Phone Measures Org',
		tag: `PM-${crypto.randomUUID()}`,
	})
	const operation = await caller.operation.create({
		name: 'Phone Measures Op',
		owningOrganizationId: organization.id,
		type: 'REAL',
	})
	await openOperationAs(ctx, operation.id) // an Operation in preparation keeps no position
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const active = statuses.find((s) => s.code === 'active')
	const unavailable = statuses.find((s) => s.code === 'unavailable')
	const [assetType] = await caller.assetType.list({ operationId: operation.id })
	if (!active || !unavailable || !assetType) throw new Error('catalog not seeded')
	const asset = await caller.asset.create({
		name: 'Ambulance 1',
		assetTypeId: assetType.id,
		organizationId: organization.id,
		operationId: operation.id,
		statusId: active.id,
	})
	await caller.assignment.assign({
		operationId: operation.id,
		userId: signUp.user.id,
		assetId: asset.id,
	})
	return {
		userId: signUp.user.id,
		token: session.token,
		caller,
		operationId: operation.id,
		assetId: asset.id,
		unavailableId: unavailable.id,
	}
}

function sdkLocation(operationId: string, timestamp: string) {
	return {
		coords: { latitude: 45.75, longitude: 4.85, accuracy: 12, altitude: 210 },
		battery: { level: 0.87, is_charging: true },
		timestamp,
		event: 'motionchange',
		odometer: 1234.5,
		is_moving: true,
		activity: { type: 'on_foot', confidence: 90 },
		extras: { operationId },
	}
}

async function post(body: unknown, token: string) {
	const res = await app.request('/api/v1/position', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: JSON.stringify(body),
	})
	return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

const measuresOf = (userId: string) =>
	db.select().from(phoneMeasures).where(eq(phoneMeasures.userId, userId))

/** L'écriture des mesures part sans être attendue : on attend qu'elle ait eu lieu. */
async function waitForMeasures(userId: string, count: number) {
	const start = Date.now()
	while (Date.now() - start < 3000) {
		const rows = await measuresOf(userId)
		if (rows.length >= count) return rows
		await new Promise((resolve) => setTimeout(resolve, 25))
	}
	return measuresOf(userId)
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 200))

beforeEach(() => {
	vi.stubEnv('PHONE_MEASURES_USERS', '*')
	writer.override = null
})
afterEach(() => {
	vi.unstubAllEnvs()
})

describe('POST /api/v1/position — Mesures du téléphone', () => {
	it('écrit une ligne `position` par position acceptée, sans doublon au renvoi', async () => {
		const { userId, token, operationId } = await assignedOperation()
		const batch = {
			location: [
				sdkLocation(operationId, '2026-12-27T10:00:00.000Z'),
				sdkLocation(operationId, '2026-12-27T10:00:10.000Z'),
			],
		}
		await post(batch, token)
		const rows = await waitForMeasures(userId, 2)
		expect(rows).toHaveLength(2)
		expect(rows[0]).toMatchObject({
			source: 'position',
			operationId,
			batteryLevel: 87,
			isCharging: true,
			isMoving: true,
			activity: 'on_foot',
			activityConfidence: 90,
			event: 'motionchange',
			odometer: 1234.5,
			altitude: 210,
		})

		await post(batch, token)
		await settle()
		expect(await measuresOf(userId)).toHaveLength(2)
	})

	it('variable vide : aucune ligne', async () => {
		vi.stubEnv('PHONE_MEASURES_USERS', '')
		const { userId, token, operationId } = await assignedOperation()
		await post({ location: [sdkLocation(operationId, '2026-12-27T10:00:00.000Z')] }, token)
		await settle()
		expect(await measuresOf(userId)).toHaveLength(0)
	})

	it('une personne absente de la liste : aucune ligne', async () => {
		vi.stubEnv('PHONE_MEASURES_USERS', 'someone-else')
		const { userId, token, operationId } = await assignedOperation()
		await post({ location: [sdkLocation(operationId, '2026-12-27T10:00:00.000Z')] }, token)
		await settle()
		expect(await measuresOf(userId)).toHaveLength(0)
	})

	it('rien pour une position refusée : Pause, sans affectation, Opération clôturée', async () => {
		const paused = await assignedOperation()
		await db
			.update(assets)
			.set({ statusId: paused.unavailableId })
			.where(eq(assets.id, paused.assetId))
		await post(
			{ location: [sdkLocation(paused.operationId, '2026-12-27T10:00:00.000Z')] },
			paused.token,
		)

		const unassigned = await assignedOperation()
		const other = await assignedOperation()
		await post(
			{ location: [sdkLocation(other.operationId, '2026-12-27T10:00:00.000Z')] },
			unassigned.token,
		)

		const closed = await assignedOperation()
		await closed.caller.operation.update({ id: closed.operationId, status: 'ACTIVE' })
		await closed.caller.operation.update({ id: closed.operationId, status: 'CLOSED' })
		await new Promise((resolve) => setTimeout(resolve, 20))
		await post(
			{ location: [sdkLocation(closed.operationId, new Date().toISOString())] },
			closed.token,
		)

		await settle()
		expect(await measuresOf(paused.userId)).toHaveLength(0)
		expect(await measuresOf(unassigned.userId)).toHaveLength(0)
		expect(await measuresOf(closed.userId)).toHaveLength(0)
	})

	it('une erreur d’écriture des mesures ne fait pas échouer la position', async () => {
		writer.override = () => Promise.reject(new Error('phone_measures down'))
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const { token, operationId } = await assignedOperation()
		const res = await post(
			{ location: [sdkLocation(operationId, '2026-12-27T10:00:00.000Z')] },
			token,
		)
		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ accepted: 1, stored: 1 })
		expect(
			await db.select().from(positions).where(eq(positions.operationId, operationId)),
		).toHaveLength(1)
		await settle()
		expect(warn).toHaveBeenCalledWith(
			'[phone-measures] position measures not written',
			expect.any(Error),
		)
		warn.mockRestore()
	})

	it('une écriture des mesures qui ne finit pas ne fait pas attendre la position', async () => {
		writer.override = () => new Promise<void>(() => {})
		const { token, operationId } = await assignedOperation()
		const res = await post(
			{ location: [sdkLocation(operationId, '2026-12-27T10:00:00.000Z')] },
			token,
		)
		expect(res.body).toMatchObject({ accepted: 1, stored: 1 })
	})
})

afterAll(async () => {
	await settle()
	await mqttClient.endAsync()
	await new Promise((resolve) => setImmediate(resolve))
	await pool.end()
})
