import {
	accounts,
	alerts,
	assignments,
	db,
	deviceRegistrations,
	eq,
	logEntries,
	messages,
	operationMembers,
	phoneMeasures,
	pool,
	positions,
	sessions,
	soloOutings,
	twoFactors,
	users,
} from '@faufil/db'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { unzipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { app } from '../index'
import { exportSlots } from '../operation-export/export-slots'
import { serverExportSlots } from '../operation-export/server-export-slots'
import { createMyDataRoutes } from './routes'

// A person's « Mes données » zip, through the real route and database. The
// Operation holds a second person whose name, e-mail and rows must never show.

const routes = createMyDataRoutes({ slots: exportSlots(10) })
const tag = crypto.randomUUID().slice(0, 8)
const MY_NAME = `Inès Demandeuse ${tag}`
const OTHER_NAME = `Hugo Voisin ${tag}`
const MY_TEXT = `Arrivés au col ${tag}, tout va bien`
const OTHER_TEXT = `Message du voisin ${tag}`
const NARRATIVE = `Renforts demandés ${tag}`
const SYSTEM_TEXT = `Affectation de ${OTHER_NAME} à VL 1`
const FILES = [
	'LISEZMOI.txt',
	'profil.json',
	'appartenances.json',
	'appareils-et-sessions.json',
	'affectations.csv',
	'positions.csv',
	'messages.csv',
	'journal.csv',
	'alertes-et-sorties.csv',
	'mesures-du-telephone.csv',
]

let me: { userId: string; email: string; cookie: string }
let other: { userId: string; email: string }

async function cookieOf(email: string): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({ email, password: 'correct-horse-battery-staple' }),
	})
	return (res.headers.get('set-cookie') ?? '').split(';')[0] as string
}

async function person(name: string) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.update(users).set({ name }).where(eq(users.id, userId))
	const email = ctx.session?.user.email as string
	return { userId, ctx, email, cookie: await cookieOf(email) }
}

async function unzip(res: Response): Promise<Record<string, string>> {
	const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
	const decoder = new TextDecoder()
	return Object.fromEntries(
		Object.entries(files).map(([name, data]) => [name, decoder.decode(data)]),
	)
}

function position(userId: string, operationId: string, assetId: string, at: string, lat: number) {
	return {
		id: crypto.randomUUID(),
		operationId,
		assetId,
		userId,
		lat,
		lon: 6.1,
		accuracy: 5,
		capturedAt: new Date(at),
	}
}

beforeAll(async () => {
	const owner = await person(OTHER_NAME)
	other = owner
	const org = await createOrganizationAs(owner.ctx)
	const { operation, asset } = await createOperationWithAssetAs(owner.ctx, org.id)
	const mine = await person(MY_NAME)
	me = mine
	const operationId = operation.id
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId: me.userId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await db.insert(assignments).values([
		{ id: crypto.randomUUID(), operationId, userId: me.userId, assetId: asset.id },
		{ id: crypto.randomUUID(), operationId, userId: other.userId, assetId: asset.id },
	])
	await db
		.insert(positions)
		.values([
			position(me.userId, operationId, asset.id, '2026-12-20T08:00:00Z', 45.111),
			position(me.userId, operationId, asset.id, '2026-12-20T08:00:01Z', 45.112),
			position(me.userId, operationId, asset.id, '2026-12-20T08:00:02Z', 45.113),
			position(other.userId, operationId, asset.id, '2026-12-20T08:00:00Z', 45.999),
		])
	await db.insert(messages).values([
		{
			id: crypto.randomUUID(),
			operationId,
			targetType: 'operation',
			authorId: me.userId,
			authorOrganizationId: org.id,
			text: MY_TEXT,
		},
		{
			id: crypto.randomUUID(),
			operationId,
			targetType: 'operation',
			authorId: other.userId,
			authorOrganizationId: org.id,
			text: OTHER_TEXT,
		},
	])
	await db.insert(logEntries).values([
		{
			id: crypto.randomUUID(),
			operationId,
			authorId: me.userId,
			authorLabel: MY_NAME,
			kind: 'manual',
			content: NARRATIVE,
			visibility: 'OPERATION',
		},
		{
			id: crypto.randomUUID(),
			operationId,
			authorId: me.userId,
			kind: 'system',
			content: SYSTEM_TEXT,
			visibility: 'OPERATION',
			code: 'ASSIGNMENT_CHANGED',
			level: '1',
		},
	])
	await db.insert(alerts).values({
		id: crypto.randomUUID(),
		operationId,
		assetId: asset.id,
		userId: me.userId,
		cause: 'sos',
		state: 'closed',
		acknowledgedAt: new Date(),
		acknowledgedBy: other.userId,
		closedAt: new Date(),
		closedBy: other.userId,
		closeReason: 'lifted',
	})
	await db.insert(soloOutings).values({
		id: crypto.randomUUID(),
		operationId,
		assetId: asset.id,
		userId: me.userId,
		startedBy: other.userId,
		plannedEndAt: new Date(),
		checkInIntervalMinutes: 30,
		graceMinutes: 5,
		signalLostMinutes: 15,
		nextCheckInDueAt: new Date(),
		endedAt: new Date(),
	})
	// Phone Measures have no foreign key to `users`: they are exported all the same.
	const measure = (userId: string, appVersion: string) => ({
		id: crypto.randomUUID(),
		userId,
		operationId,
		source: 'phone' as const,
		capturedAt: new Date('2026-12-20T08:00:00Z'),
		network: 'wifi',
		launchId: 'L1',
		seq: 1,
		appVersion,
	})
	await db
		.insert(phoneMeasures)
		.values([measure(me.userId, `mine-${tag}`), measure(other.userId, `theirs-${tag}`)])
	await db.insert(deviceRegistrations).values({
		id: crypto.randomUUID(),
		userId: me.userId,
		platform: 'android',
		channel: 'unifiedpush',
		address: `https://push.example.test/secret-endpoint-${tag}`,
	})
	await db.insert(twoFactors).values({
		id: crypto.randomUUID(),
		userId: me.userId,
		secret: `totp-secret-${tag}`,
		backupCodes: `backup-codes-${tag}`,
	})
})

afterAll(async () => {
	await pool.end()
})

describe('GET /api/my-data', () => {
	it('refuses without a session', async () => {
		expect((await routes.request('/')).status).toBe(401)
		expect((await routes.request('/check')).status).toBe(401)
	})

	it('answers the check with 204 for a signed-in person', async () => {
		const res = await routes.request('/check', { headers: { Cookie: me.cookie } })
		expect(res.status).toBe(204)
	})

	it("gives the person's own data, and nothing of anyone else", async () => {
		const res = await routes.request('/', { headers: { Cookie: me.cookie } })
		expect(res.status).toBe(200)
		expect(res.headers.get('content-disposition')).toMatch(
			/attachment; filename="mes-donnees-faufil-\d{4}-\d{2}-\d{2}\.zip"/,
		)
		const files = await unzip(res)
		expect(Object.keys(files).sort()).toEqual([...FILES].sort())

		expect(JSON.parse(files['profil.json'] as string)).toMatchObject({
			nom: MY_NAME,
			email: me.email,
			doubleAuthentification: false,
		})
		expect(JSON.parse(files['appartenances.json'] as string).operations).toEqual([
			expect.objectContaining({ role: 'MEMBER', operation: 'Position Test Op' }),
		])
		expect(files['positions.csv']?.trim().split('\r\n')).toHaveLength(4)
		expect(files['positions.csv']).toContain('45.113')
		expect(files['mesures-du-telephone.csv']?.trim().split('\r\n')).toHaveLength(2)
		expect(files['mesures-du-telephone.csv']).toContain(`mine-${tag}`)
		expect(files['affectations.csv']?.trim().split('\r\n')).toHaveLength(2)
		expect(files['messages.csv']).toContain(MY_TEXT)
		expect(files['journal.csv']).toContain(NARRATIVE)
		expect(files['journal.csv']).toContain('ASSIGNMENT_CHANGED')
		expect(files['alertes-et-sorties.csv']).toContain('sos')
		expect(files['alertes-et-sorties.csv']).toContain('sortie en solo')
		expect(JSON.parse(files['appareils-et-sessions.json'] as string).appareils).toHaveLength(1)

		const all = Object.values(files).join('\n')
		expect(all).not.toContain(OTHER_NAME)
		expect(all).not.toContain(other.email)
		expect(all).not.toContain(OTHER_TEXT)
		expect(all).not.toContain('45.999')
		expect(all).not.toContain(`theirs-${tag}`)
		expect(all).not.toContain(other.userId)
	})

	it('ignores an identifier added to the address', async () => {
		const res = await routes.request(`/?userId=${other.userId}&user=${other.userId}`, {
			headers: { Cookie: me.cookie },
		})
		const all = Object.values(await unzip(res)).join('\n')
		expect(all).toContain(MY_NAME)
		expect(all).not.toContain(OTHER_NAME)
	})

	it('never carries a secret', async () => {
		const files = await unzip(await routes.request('/', { headers: { Cookie: me.cookie } }))
		const all = Object.values(files).join('\n')
		const sessionRows = await db.select().from(sessions).where(eq(sessions.userId, me.userId))
		const accountRows = await db.select().from(accounts).where(eq(accounts.userId, me.userId))
		const secrets = [
			...sessionRows.map((row) => row.token),
			...accountRows.flatMap((row) => [row.password, row.accessToken, row.refreshToken]),
			`totp-secret-${tag}`,
			`backup-codes-${tag}`,
			`secret-endpoint-${tag}`,
		].filter((value): value is string => Boolean(value))
		expect(secrets.length).toBeGreaterThanOrEqual(4)
		for (const secret of secrets) expect(all).not.toContain(secret)
		expect(all).not.toMatch(/"(token|password|secret|backupCodes|address)"/i)
	})

	it('says right of access, never portability', async () => {
		const files = await unzip(await routes.request('/', { headers: { Cookie: me.cookie } }))
		expect(files['LISEZMOI.txt']).toContain("droit d'accès")
		expect(Object.values(files).join('\n')).not.toMatch(/portabilit/i)
	})

	it('gives a valid zip to a person with no Operation', async () => {
		const lone = await person(`Solo ${tag}`)
		const res = await routes.request('/', { headers: { Cookie: lone.cookie } })
		expect(res.status).toBe(200)
		const files = await unzip(res)
		expect(Object.keys(files).sort()).toEqual([...FILES].sort())
		expect(files['positions.csv']?.trim().split('\r\n')).toHaveLength(1)
		expect(JSON.parse(files['appartenances.json'] as string).operations).toEqual([])
	})

	it('runs one export at a time per person, and frees it once the download stops', async () => {
		const limited = createMyDataRoutes({ slots: exportSlots(10) })
		const first = await limited.request('/', { headers: { Cookie: me.cookie } })
		expect(first.status).toBe(200)
		expect((await limited.request('/', { headers: { Cookie: me.cookie } })).status).toBe(429)
		expect((await limited.request('/check', { headers: { Cookie: me.cookie } })).status).toBe(429)
		const lone = await person(`Autre ${tag}`)
		expect((await limited.request('/check', { headers: { Cookie: lone.cookie } })).status).toBe(204)
		await first.body?.cancel()
		expect((await limited.request('/check', { headers: { Cookie: me.cookie } })).status).toBe(204)
	})

	it('shares the server limit with the Operation export', async () => {
		const holds = [serverExportSlots.acquire(), serverExportSlots.acquire()]
		try {
			const res = await app.request('/api/my-data', { headers: { Cookie: me.cookie } })
			expect(res.status).toBe(429)
		} finally {
			for (const hold of holds) hold?.()
		}
	})
})
