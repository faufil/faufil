// Les tests que la première tentative n'avait pas : chaque payload
// ici a la forme que le SDK émet RÉELLEMENT, et il existe un chemin nominal complet.
//
// La version revertée était verte sur des payloads de la forme `[{location: {…}}]`, que le
// SDK ne produit jamais, et laissait le chemin nominal en commentaire faute d'Opération et
// d'Assignment à monter. Résultat : 400 sur chaque envoi en production, invisible en CI.
//
// La forme de référence vient de trois sources concordantes : le groupe `http` des types
// (`rootProperty` non renseigné ⇒ défaut `location`), la doc HTTP embarquée du SDK, et
// l'erreur interne du binaire natif `TSLocationManager` — « Cannot attach HTTP #params to
// an HTTP request with JSON data of type [Array], not an {Object] » — qui prouve qu'en
// `batchSync: true` la donnée est un Array sous la propriété racine.

import { and, assets, auth, db, eq, logEntries, pool, positions, sessions } from '@faufil/db'
import { type Context, appRouter, createCallerFactory, mqttClient } from '@faufil/shared'
import { openOperationAs } from '@faufil/shared/src/testing/opened-operation'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

const createCaller = createCallerFactory(appRouter)

async function signUpWithBearerToken() {
	const email = `position-sync-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Position Sync Test' },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')

	const ctx: Context = {
		session: {
			session: session as unknown as Session,
			user: signUp.user as unknown as User,
		},
	}
	// Le plugin `bearer` de Better Auth accepte le jeton de session brut dans
	// `Authorization: Bearer` — c'est ce que le SDK enverra, configuré côté App Terrain.
	return { userId: signUp.user.id, token: session.token, ctx }
}

// Une Opération, un Moyen et une Assignment active pour l'appelant : le décor minimal
// pour qu'une position soit ingérable. Sans lui il n'y a pas de chemin nominal à tester,
// ce qui manquait quand la première version de la route ne stockait rien.
async function assignedOperation({ open = true } = {}) {
	const { userId, token, ctx } = await signUpWithBearerToken()
	const caller = createCaller(ctx)

	const organization = await caller.organization.create({
		name: 'Position Sync Org',
		tag: `PS-${crypto.randomUUID()}`,
	})
	const operation = await caller.operation.create({
		name: 'Position Sync Op',
		owningOrganizationId: organization.id,
		type: 'REAL',
	})
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const activeStatus = statuses.find((s) => s.code === 'active')
	const unavailableStatus = statuses.find((s) => s.code === 'unavailable')
	if (!activeStatus || !unavailableStatus) throw new Error('statuses not seeded')

	const [assetType] = await caller.assetType.list({ operationId: operation.id })
	if (!assetType) throw new Error('no assetType seeded')

	const asset = await caller.asset.create({
		name: 'Ambulance 1',
		assetTypeId: assetType.id,
		organizationId: organization.id,
		operationId: operation.id,
		statusId: activeStatus.id,
	})
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	if (open) await openOperationAs(ctx, operation.id) // en préparation, aucune position gardée
	return {
		userId,
		token,
		caller,
		operationId: operation.id,
		assetId: asset.id,
		activeStatus,
		unavailableStatus,
	}
}

// Un relevé au format exact du SDK. `extras` est fusionné par le SDK dans chaque relevé,
// pas hissé au niveau du lot — la fixture le reflète.
function sdkLocation(
	operationId: string | null,
	overrides: Record<string, unknown> = {},
	coordsOverrides: Record<string, unknown> = {},
) {
	return {
		coords: {
			latitude: 45.75,
			longitude: 4.85,
			accuracy: 12.4,
			heading: 180.5,
			speed: 3.2,
			altitude: 210,
			// Champs que le SDK envoie et que nous n'exploitons pas : ils doivent
			// traverser sans faire échouer le lot.
			altitude_accuracy: 5,
			...coordsOverrides,
		},
		// Le SDK émet une FRACTION 0.0–1.0, pas un pourcentage.
		battery: { level: 0.87, is_charging: false },
		timestamp: '2026-08-14T10:00:00.000Z',
		uuid: crypto.randomUUID(),
		event: 'motionchange',
		odometer: 1234.5,
		is_moving: true,
		mock: false,
		activity: { type: 'on_foot', confidence: 90 },
		...(operationId ? { extras: { operationId } } : {}),
		...overrides,
	}
}

async function post(body: unknown, token?: string) {
	const res = await app.request('/api/v1/position', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(body),
	})
	return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

function storedFor(operationId: string) {
	return db.select().from(positions).where(eq(positions.operationId, operationId))
}

function sleep(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms))
}

// `logSystemEvent` is deliberately fire-and-forget (packages/shared/src/routers/log-
// entry.ts) — same polling precedent as `waitFor` in router.integration.test.ts, applied
// here to the `ASSET_STATUS_CHANGED` entry a Pause/resume writes: the server reads
// exactly this entry's `newStatusCode` to reconstruct the Pause window.
async function waitForStatusChangeEntry(assetId: string, newStatusCode: string, timeoutMs = 3000) {
	const start = Date.now()
	while (Date.now() - start < timeoutMs) {
		const [row] = await db
			.select()
			.from(logEntries)
			.where(
				and(
					eq(logEntries.targetId, assetId),
					eq(logEntries.code, 'ASSET_STATUS_CHANGED'),
					eq(logEntries.newStatusCode, newStatusCode),
				),
			)
		if (row) return row
		await sleep(50)
	}
	throw new Error(`waitForStatusChangeEntry(${assetId}, ${newStatusCode}) timed out`)
}

describe('POST /api/v1/position — le format que le SDK émet réellement', () => {
	it('ingère un lot `batchSync: true` — un tableau SOUS la propriété racine', async () => {
		const { operationId, assetId, userId, token } = await assignedOperation()

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: '2026-08-14T10:00:00.000Z' }),
					sdkLocation(operationId, { timestamp: '2026-08-14T10:00:10.000Z' }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ accepted: 2, stored: 2, ignored: 0 })

		const rows = await storedFor(operationId)
		expect(rows).toHaveLength(2)
		expect(rows[0]?.assetId).toBe(assetId)
		expect(rows[0]?.userId).toBe(userId)
	})

	it('ingère un relevé unique `batchSync: false` — un objet sous la propriété racine', async () => {
		const { operationId, token } = await assignedOperation()

		const res = await post({ location: sdkLocation(operationId) }, token)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ accepted: 1, stored: 1, ignored: 0 })
		expect(await storedFor(operationId)).toHaveLength(1)
	})
})

describe('POST /api/v1/position — traduction des unités du SDK', () => {
	it('convertit `battery.level` 0.0–1.0 en pourcentage entier', async () => {
		const { operationId, token } = await assignedOperation()

		await post({ location: sdkLocation(operationId) }, token)

		const [row] = await storedFor(operationId)
		// 0.87 du SDK, PAS 0.87 en base — c'est la régression exacte de la première version.
		expect(row?.batteryLevel).toBe(87)
	})

	it('traduit la sentinelle `-1` de heading/speed en null', async () => {
		const { operationId, token } = await assignedOperation()

		await post({ location: sdkLocation(operationId, {}, { heading: -1, speed: -1 }) }, token)

		const [row] = await storedFor(operationId)
		expect(row?.heading).toBeNull()
		expect(row?.speed).toBeNull()
	})

	it("traduit une batterie indisponible (-1, iOS) en null plutôt qu'en -100 %", async () => {
		const { operationId, token } = await assignedOperation()

		await post({ location: sdkLocation(operationId, { battery: { level: -1 } }) }, token)

		const [row] = await storedFor(operationId)
		expect(row?.batteryLevel).toBeNull()
	})

	it('conserve heading et speed quand ils sont réellement mesurés', async () => {
		const { operationId, token } = await assignedOperation()

		await post({ location: sdkLocation(operationId) }, token)

		const [row] = await storedFor(operationId)
		expect(Number(row?.heading)).toBeCloseTo(180.5, 1)
		expect(Number(row?.speed)).toBeCloseTo(3.2, 1)
	})
})

// La règle la moins intuitive de ce transport : le SDK ne détruit un enregistrement que
// sur 2xx, et sur non-2xx il le remet en file ET arrête son service HTTP. Un rejet
// définitif rendu en 4xx bloquerait donc toute la remontée de l'appareil jusqu'à
// `maxDaysToPersist`. Ces tests sont le garde-fou de cette règle.
describe('POST /api/v1/position — un rejet définitif répond 2xx pour ne pas bloquer la file', () => {
	it('sans Assignment active : 2xx et rien en base', async () => {
		const { token } = await signUpWithBearerToken()
		const orphanOperationId = crypto.randomUUID()

		const res = await post({ location: sdkLocation(orphanOperationId) }, token)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 0,
			ignored: 1,
			reasons: { 'no-active-assignment': 1 },
		})
	})

	it('Moyen en Pause (`unavailable`) : 2xx, rien enregistré, rien diffusé', async () => {
		const { operationId, assetId, token, unavailableStatus } = await assignedOperation()
		await db.update(assets).set({ statusId: unavailableStatus.id }).where(eq(assets.id, assetId))

		const res = await post(
			{ location: [sdkLocation(operationId), sdkLocation(operationId)] },
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ accepted: 0, ignored: 2, reasons: { paused: 2 } })
		expect(await storedFor(operationId)).toHaveLength(0)
	})

	it('`extras.operationId` absent : 2xx et le relevé est ignoré', async () => {
		const { token } = await signUpWithBearerToken()

		const res = await post({ location: sdkLocation(null) }, token)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ ignored: 1, reasons: { 'missing-operation-id': 1 } })
	})

	it('`extras.operationId` malformé : le relevé seul est écarté, pas la requête', async () => {
		const { operationId, token } = await assignedOperation()

		const res = await post(
			{
				location: [
					sdkLocation('pas-un-uuid'),
					sdkLocation(operationId, { timestamp: '2026-08-14T10:00:40.000Z' }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 1,
			ignored: 1,
			reasons: { 'invalid-operation-id': 1 },
		})
		expect(await storedFor(operationId)).toHaveLength(1)
	})

	it('relevé structurellement corrompu : ses voisins valides passent quand même', async () => {
		const { operationId, token } = await assignedOperation()

		const res = await post(
			{
				location: [
					// `coords` absent : le SDK n'émettrait jamais ça, mais un lot ne doit pas
					// être perdu en entier parce qu'un seul de ses relevés est illisible.
					{ timestamp: '2026-08-14T10:00:50.000Z', extras: { operationId } },
					sdkLocation(operationId, { timestamp: '2026-08-14T10:01:00.000Z' }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 1,
			stored: 1,
			ignored: 1,
			reasons: { 'invalid-reading': 1 },
		})
		expect(await storedFor(operationId)).toHaveLength(1)
	})

	it('corps illisible : 2xx et le lot est abandonné plutôt que retenté sans fin', async () => {
		const { token } = await signUpWithBearerToken()

		const res = await post({ nothing: 'that the SDK would ever send' }, token)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({ reasons: { 'invalid-payload': 1 } })
	})

	it('relevé invalide au sens du domaine : ignoré seul, ses voisins valides passent', async () => {
		const { operationId, token } = await assignedOperation()

		// `positionReportInputSchema` exige `accuracy` strictement positif — c'est
		// exactement le genre d'invariant que la première version avait perdu en court-circuitant le
		// schéma domaine.
		const res = await post(
			{
				location: [
					sdkLocation(operationId, {}, { accuracy: 0 }),
					sdkLocation(operationId, { timestamp: '2026-08-14T10:00:20.000Z' }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 1,
			stored: 1,
			ignored: 1,
			reasons: { 'invalid-reading': 1 },
		})
		expect(await storedFor(operationId)).toHaveLength(1)
	})

	// A far-future `capturedAt` used to be accepted and stored, then won every
	// later `recomputeAssetPosition` comparison forever, freezing the Moyen. The bound
	// now added to `positionReportInputSchema` must still honor rule 2 above: a 2xx with
	// the reading reported as ignored, never a non-2xx that would block the device's
	// native queue.
	it('capturedAt trop loin dans le futur : 2xx, ignoré seul, ses voisins valides passent', async () => {
		const { operationId, token } = await assignedOperation()

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: '2099-01-01T00:00:00.000Z' }),
					sdkLocation(operationId, { timestamp: '2026-08-14T10:00:20.000Z' }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 1,
			stored: 1,
			ignored: 1,
			reasons: { 'invalid-reading': 1 },
		})
		expect(await storedFor(operationId)).toHaveLength(1)
	})
})

// "Résiduel assumé" — the group-level Pause check above only catches an
// Asset paused RIGHT NOW. The remaining window: the PC declares a Pause, the device is
// offline and doesn't learn of it so keeps capturing, the Pause is lifted before the
// device regains Liaison, and it then uploads its whole backlog — Pause period included
// — after the fact, once the Asset's current status says `available`/`active` again.
describe('POST /api/v1/position — la Pause est jugée au `capturedAt`, pas au statut courant', () => {
	it('un relevé capté pendant une Pause déjà levée est rejeté, même remonté après la reprise', async () => {
		const { operationId, assetId, token, caller, unavailableStatus, activeStatus } =
			await assignedOperation()

		// Device offline throughout: three readings straddle the Pause boundary, all
		// arriving together only once the backlog is finally uploaded, well after resume.
		const beforePause = new Date()
		await sleep(20)

		await caller.asset.setMyStatus({ operationId, statusId: unavailableStatus.id })
		await waitForStatusChangeEntry(assetId, 'unavailable')
		await sleep(20)
		const duringPause = new Date()
		await sleep(20)

		await caller.asset.setMyStatus({ operationId, statusId: activeStatus.id })
		await waitForStatusChangeEntry(assetId, 'active')
		await sleep(20)
		const afterResume = new Date()

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: beforePause.toISOString() }),
					sdkLocation(operationId, { timestamp: duringPause.toISOString() }),
					sdkLocation(operationId, { timestamp: afterResume.toISOString() }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 2,
			stored: 2,
			ignored: 1,
			reasons: { 'paused-at-capture': 1 },
		})

		const rows = await storedFor(operationId)
		expect(rows).toHaveLength(2)
		const capturedTimestamps = rows.map((row) => row.capturedAt.toISOString()).sort()
		expect(capturedTimestamps).toEqual(
			[beforePause, afterResume].map((d) => d.toISOString()).sort(),
		)
	})

	it("un lot mêlant avant/pendant/après une Pause ne conserve que ce qui l'entoure", async () => {
		const { operationId, assetId, token, caller, unavailableStatus, activeStatus } =
			await assignedOperation()

		await caller.asset.setMyStatus({ operationId, statusId: unavailableStatus.id })
		await waitForStatusChangeEntry(assetId, 'unavailable')
		await sleep(20)
		const duringPauseFirst = new Date()
		await sleep(20)
		const duringPauseSecond = new Date()
		await sleep(20)

		await caller.asset.setMyStatus({ operationId, statusId: activeStatus.id })
		await waitForStatusChangeEntry(assetId, 'active')

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: duringPauseFirst.toISOString() }),
					sdkLocation(operationId, { timestamp: duringPauseSecond.toISOString() }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 0,
			ignored: 2,
			reasons: { 'paused-at-capture': 2 },
		})
		expect(await storedFor(operationId)).toHaveLength(0)
	})
})

describe('POST /api/v1/position — cas que la file native rend possibles', () => {
	it('répartit un lot portant deux Opérations plutôt que de tout ranger sous la première', async () => {
		// `extras` est persisté PAR relevé : un lot qui a attendu pendant un changement
		// d'affectation porte réellement deux Opérations. Les attribuer en bloc à la
		// première rangerait des positions sous la mauvaise Opération, en silence.
		const first = await assignedOperation()
		const secondOperationId = crypto.randomUUID()

		const res = await post(
			{
				location: [
					sdkLocation(first.operationId),
					sdkLocation(secondOperationId),
					sdkLocation(first.operationId, { timestamp: '2026-08-14T10:00:30.000Z' }),
				],
			},
			first.token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 2,
			ignored: 1,
			reasons: { 'no-active-assignment': 1 },
		})
		expect(await storedFor(first.operationId)).toHaveLength(2)
	})

	it('absorbe un lot réémis après un timeout réseau — accepté, mais non redupliqué', async () => {
		const { operationId, token } = await assignedOperation()
		const batch = { location: [sdkLocation(operationId)] }

		const first = await post(batch, token)
		const retry = await post(batch, token)

		expect(first.body).toMatchObject({ accepted: 1, stored: 1 })
		// `accepted` reste 1 (le serveur les a bien), `stored` tombe à 0 : l'index unique
		// des positions a absorbé le doublon. Les deux compteurs sont distincts pour que ce cas
		// se lise dans le journal au lieu de passer pour une perte.
		expect(retry.body).toMatchObject({ accepted: 1, stored: 0 })
		expect(await storedFor(operationId)).toHaveLength(1)
	})
})

describe('POST /api/v1/position — échec transitoire', () => {
	it('sans session : 401, le seul cas où le réessai du SDK est voulu', async () => {
		const res = await post({ location: sdkLocation(crypto.randomUUID()) })

		expect(res.status).toBe(401)
		expect(res.body).toMatchObject({ error: 'UNAUTHORIZED' })
	})
})

// Ordre délibéré, contrairement aux autres suites d'apps/api : celle-ci est la seule à
// réellement ingérer des positions, donc la seule à déclencher le consommateur MQTT
// d'`index.ts` (recompute `asset_positions` / POI Assignment). Ce consommateur interroge
// la base APRÈS la fin du test ; couper le pool en premier le faisait échouer bruyamment
// sur « Cannot use a pool after calling end on the pool ». On ferme donc la source de
// travail d'abord, puis on laisse la boucle d'événements drainer ce qui était déjà en vol.
// A CLOSED Operation drops every reading captured after `closedAt`, with a final
// 2xx so the SDK empties its queue, while a backlog captured before the closure survives.
describe('POST /api/v1/position — Opération clôturée', () => {
	it('rejette définitivement un relevé postérieur à closedAt et garde le rattrapage antérieur', async () => {
		const { operationId, token, caller } = await assignedOperation()
		const beforeClosure = new Date()
		await sleep(20)
		await caller.operation.update({ id: operationId, status: 'ACTIVE' })
		await caller.operation.update({ id: operationId, status: 'CLOSED' })
		await sleep(20)
		const afterClosure = new Date()

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: beforeClosure.toISOString() }),
					sdkLocation(operationId, { timestamp: afterClosure.toISOString() }),
				],
			},
			token,
		)

		expect(res.status).toBe(200)
		expect(res.body).toMatchObject({
			accepted: 1,
			stored: 1,
			ignored: 1,
			reasons: { 'operation-closed': 1 },
		})
		const rows = await storedFor(operationId)
		expect(rows.map((row) => row.capturedAt.toISOString())).toEqual([beforeClosure.toISOString()])
	})

	it('reprend l’ingestion après une réouverture', async () => {
		const { operationId, token, caller } = await assignedOperation()
		await caller.operation.update({ id: operationId, status: 'ACTIVE' })
		await caller.operation.update({ id: operationId, status: 'CLOSED' })
		await caller.operation.update({ id: operationId, status: 'ACTIVE' })
		await sleep(20)

		const res = await post(
			{ location: [sdkLocation(operationId, { timestamp: new Date().toISOString() })] },
			token,
		)
		expect(res.body).toMatchObject({ accepted: 1, ignored: 0 })
	})
})

describe('POST /api/v1/position — Opération pas encore ouverte', () => {
	it('ignore tout relevé en préparation, en 2xx avec la raison, sans rien accepter', async () => {
		const { operationId, token } = await assignedOperation({ open: false })
		const location = [sdkLocation(operationId, { timestamp: new Date().toISOString() })]

		const res = await post({ location }, token)

		expect(res.status).toBe(200)
		// `accepted: 0` : la marque « dernière transmission » du téléphone n'avance pas.
		expect(res.body).toMatchObject({
			accepted: 0,
			stored: 0,
			ignored: 1,
			reasons: { 'operation-not-open': 1 },
		})
		expect(await storedFor(operationId)).toHaveLength(0)
	})

	it('ne garde d’une file accumulée que les relevés faits après l’ouverture', async () => {
		const { operationId, token, caller } = await assignedOperation({ open: false })
		const before = new Date(Date.now() - 60_000)
		await caller.operation.update({ id: operationId, status: 'ACTIVE' })
		await sleep(20)
		const after = new Date()

		const res = await post(
			{
				location: [
					sdkLocation(operationId, { timestamp: before.toISOString() }),
					sdkLocation(operationId, { timestamp: after.toISOString() }),
				],
			},
			token,
		)

		expect(res.body).toMatchObject({
			accepted: 1,
			ignored: 1,
			reasons: { 'operation-not-open': 1 },
		})
		const rows = await storedFor(operationId)
		expect(rows.map((row) => row.capturedAt.toISOString())).toEqual([after.toISOString()])
	})
})

afterAll(async () => {
	await mqttClient.endAsync()
	await new Promise((resolve) => setImmediate(resolve))
	await pool.end()
})
