import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	and,
	assetPositionHistory,
	assets,
	assignments,
	db,
	eq,
	logEntries,
	operationMembers,
	operations,
	poiAssignments,
	pointsOfInterest,
	pool,
	users,
	zones,
} from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { unzipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { app } from '../index'
import type { exportPieces } from './build'
import { exportSlots } from './export-slots'
import { createOperationExportRoutes } from './routes'

// The Operation's zip export, through the real route, database and GDAL.

const hasGdal = spawnSync('ogrinfo', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogrinfo) is required for these tests')

const routes = createOperationExportRoutes()
const CREW_NAME = `Zoé Témoin ${crypto.randomUUID().slice(0, 8)}`
const ADMIN_NAME = `Admin Export ${crypto.randomUUID().slice(0, 8)}`

let adminCtx: Context
let adminCookie: string
let operationId: string
let otherOperationId: string

async function cookieOf(ctx: Context): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({
			email: ctx.session?.user.email,
			password: 'correct-horse-battery-staple',
		}),
	})
	return (res.headers.get('set-cookie') ?? '').split(';')[0] as string
}

async function memberCookie(role: 'ADMIN' | 'EDITOR' | 'MEMBER' | 'OBSERVER' | null) {
	const { userId, ctx } = await signUpAndAuthenticate()
	if (role) {
		await db
			.insert(operationMembers)
			.values({ id: crypto.randomUUID(), operationId, userId, organizationId: null, role })
	}
	return { userId, cookie: await cookieOf(ctx) }
}

function download(cookie: string | null, query: string, id = operationId, on = routes) {
	return on.request(`/${id}?${query}`, { headers: cookie ? { Cookie: cookie } : {} })
}

async function unzip(res: Response): Promise<Record<string, string>> {
	const files = unzipSync(new Uint8Array(await res.arrayBuffer()))
	const decoder = new TextDecoder()
	return Object.fromEntries(
		Object.entries(files).map(([name, data]) => [name, decoder.decode(data)]),
	)
}

async function exportEntries(id = operationId) {
	return db
		.select({ content: logEntries.content, createdAt: logEntries.createdAt })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, id), eq(logEntries.code, 'OPERATION_EXPORTED')))
}

function at(minutes: number): Date {
	return new Date(Date.UTC(2026, 11, 20, 8, minutes))
}

// An Operation with a Moyen and its trace, a Moyen temporaire named after its
// crew member, a Moyen without positions, a POI, a Zone and a Dépêche.
async function seedOperation(ctx: Context, organizationId: string, label: string) {
	const { operation, asset } = await createOperationWithAssetAs(ctx, organizationId)
	await db
		.update(operations)
		.set({ name: `Opération ${label}` })
		.where(eq(operations.id, operation.id))
	await db
		.update(assets)
		.set({ name: `VSAV ${label}` })
		.where(eq(assets.id, asset.id))
	const [template] = await db.select().from(assets).where(eq(assets.id, asset.id))
	if (!template) throw new Error('no asset')
	const temporaryId = crypto.randomUUID()
	await db.insert(assets).values([
		{ ...template, id: temporaryId, name: CREW_NAME, temporary: true },
		{ ...template, id: crypto.randomUUID(), name: `VSAV ${label}` },
	])
	const crew = await signUpAndAuthenticate()
	await db.update(users).set({ name: CREW_NAME }).where(eq(users.id, crew.userId))
	await db.insert(assignments).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: crew.userId,
		assetId: temporaryId,
		startedAt: at(0),
	})
	const point = (assetId: string, minute: number) => ({
		id: crypto.randomUUID(),
		assetId,
		operationId: operation.id,
		lat: (45700 + minute) / 1000,
		lon: (4800 + minute) / 1000,
		heading: 90,
		speed: 3.5,
		capturedAt: at(minute),
	})
	await db
		.insert(assetPositionHistory)
		.values([point(asset.id, 1), point(asset.id, 2), point(asset.id, 3), point(temporaryId, 4)])
	const poiId = crypto.randomUUID()
	await db.insert(pointsOfInterest).values({
		id: poiId,
		operationId: operation.id,
		name: `PMA ${label}`,
		poiTypeId: await defaultPoiTypeId(ctx, operation.id),
		lat: 45.75,
		lon: 4.85,
	})
	await db.insert(zones).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		name: `Zone ${label}`,
		type: 'interdite',
		zoneTypeId: await defaultZoneTypeId(ctx, operation.id),
		geometry: {
			type: 'Polygon',
			coordinates: [
				[
					[4.8, 45.7],
					[4.9, 45.7],
					[4.9, 45.8],
					[4.8, 45.7],
				],
			],
		},
	})
	await db.insert(poiAssignments).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		poiId,
		assetId: asset.id,
		startedAt: at(1),
		arrivedAt: at(3),
	})
	return operation.id
}

beforeAll(async () => {
	const admin = await signUpAndAuthenticate()
	adminCtx = admin.ctx
	await db.update(users).set({ name: ADMIN_NAME }).where(eq(users.id, admin.userId))
	adminCookie = await cookieOf(adminCtx)
	const org = await createOrganizationAs(adminCtx)
	operationId = await seedOperation(adminCtx, org.id, 'Alpha')
	otherOperationId = await seedOperation(adminCtx, org.id, 'Bravo')
})

afterAll(async () => {
	await pool.end()
})

describe('GET /api/operation-export/:operationId — access', () => {
	it('serves an Admin and an Éditeur', async () => {
		const editor = await memberCookie('EDITOR')
		for (const cookie of [adminCookie, editor.cookie]) {
			const res = await download(cookie, 'data=poi')
			expect(res.status).toBe(200)
			expect(res.headers.get('content-type')).toBe('application/zip')
			expect(res.headers.get('content-disposition')).toMatch(
				/^attachment; filename="Operation-Alpha-\d{4}-\d{2}-\d{2}\.zip"$/,
			)
			await res.arrayBuffer()
		}
	})

	it('refuses everyone else, and writes nothing to the Journal', async () => {
		const before = (await exportEntries()).length
		for (const role of ['MEMBER', 'OBSERVER', null] as const) {
			const { cookie } = await memberCookie(role)
			expect((await download(cookie, 'data=poi')).status).toBe(403)
		}
		expect((await download(null, 'data=poi')).status).toBe(401)
		expect((await download(adminCookie, 'data=')).status).toBe(400)
		expect((await download(adminCookie, 'data=poi,messages')).status).toBe(400)
		expect((await download(adminCookie, 'names=1')).status).toBe(400)
		expect(await exportEntries()).toHaveLength(before)
	})

	it('is mounted on the app', async () => {
		const res = await app.request(`/api/operation-export/${operationId}?data=zones`, {
			headers: { Cookie: adminCookie },
		})
		expect(res.status).toBe(200)
		await res.arrayBuffer()
	})
})

describe('GET /api/operation-export/:operationId — content', () => {
	const ALL = 'data=traces,poi,zones,positions,affectations,depeches'

	it('holds only the data asked for, and only this Operation', async () => {
		const files = await unzip(await download(adminCookie, 'data=poi,zones'))
		expect(Object.keys(files).sort()).toEqual([
			'LISEZMOI.txt',
			'poi.geojson',
			'poi.kml',
			'zones.geojson',
			'zones.kml',
		])
		const all = await unzip(await download(adminCookie, ALL))
		const text = Object.entries(all).flat().join('\n')
		expect(text).toContain('PMA Alpha')
		expect(text).not.toMatch(/Bravo/)
		expect(
			Object.keys(all)
				.filter((name) => name.startsWith('traces/'))
				.sort(),
		).toEqual(['traces/Moyen-temporaire-1.gpx', 'traces/VSAV-Alpha.gpx'])
		expect(all['positions.csv']?.split('\r\n')[1]).toBe(
			'Moyen temporaire 1,2026-12-20T08:04:00.000000Z,45.704,4.804,90,3.5',
		)
		expect(all['depeches.csv']).toContain('VSAV Alpha,poi,PMA Alpha,2026-12-20T08:01:00.000Z,,')
	})

	it('names nobody without the option, Moyens temporaires included', async () => {
		const files = await unzip(await download(adminCookie, ALL))
		const text = Object.entries(files).flat().join('\n')
		expect(text).not.toContain(CREW_NAME)
		expect(text).not.toContain(ADMIN_NAME)
		expect(files['affectations.csv']).toContain('Personne 1,Moyen temporaire 1,')
		expect(files['LISEZMOI.txt']).toContain('reste tel quel')
	})

	it('names people with the option', async () => {
		const files = await unzip(await download(adminCookie, `${ALL}&names=1`))
		expect(files['affectations.csv']).toContain(`${CREW_NAME},${CREW_NAME},`)
		expect(files['LISEZMOI.txt']).toContain(ADMIN_NAME)
	})

	it('writes the Journal entry before the first byte', async () => {
		let entriesAtFirstPiece = -1
		const before = (await exportEntries()).length
		const spy: typeof exportPieces = async function* () {
			entriesAtFirstPiece = (await exportEntries()).length
			yield { file: 'LISEZMOI.txt', data: 'x' }
		}
		const res = await download(
			adminCookie,
			'data=traces',
			operationId,
			createOperationExportRoutes({ pieces: spy }),
		)
		await res.arrayBuffer()
		expect(entriesAtFirstPiece).toBe(before + 1)
		const [last] = (await exportEntries()).sort(
			(a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
		)
		expect(last?.content).toBe("Export de l'opération en zip : traces, sans noms.")
	})

	it('cuts the response on an error mid-way, never a zip that opens', async () => {
		const failing: typeof exportPieces = async function* () {
			yield { file: 'positions.csv', data: 'x'.repeat(200_000) }
			throw new Error('database gone')
		}
		const res = await download(
			adminCookie,
			'data=positions',
			operationId,
			createOperationExportRoutes({ pieces: failing }),
		)
		expect(res.status).toBe(200)
		await expect(res.arrayBuffer()).rejects.toThrow('database gone')
	})

	it('runs two exports at once, refuses a third, and frees the place of an interrupted one', async () => {
		const limited = createOperationExportRoutes({ slots: exportSlots(2) })
		const first = await download(adminCookie, 'data=poi', operationId, limited)
		const second = await download(adminCookie, 'data=poi', operationId, limited)
		expect((await download(adminCookie, 'data=poi', operationId, limited)).status).toBe(429)
		await first.body?.cancel()
		const third = await download(adminCookie, 'data=poi', operationId, limited)
		expect(third.status).toBe(200)
		await Promise.all([second.arrayBuffer(), third.arrayBuffer()])
	})
})

describe('an anonymized Operation', () => {
	it('exports « Anonymisé » in place of the person, even with the option', async () => {
		await db
			.update(operations)
			.set({ historyAnonymizedAt: new Date() })
			.where(eq(operations.id, otherOperationId))
		const res = await download(adminCookie, 'data=affectations,traces&names=1', otherOperationId)
		const files = await unzip(res)
		const text = Object.entries(files).flat().join('\n')
		expect(text).not.toContain(CREW_NAME)
		expect(files['affectations.csv']).toContain('Anonymisé,Moyen temporaire 1,')
	})
})

describe.skipIf(!hasGdal)('read back by GDAL', () => {
	let work: string
	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'operation-export-'))
	})
	afterAll(async () => {
		await rm(work, { recursive: true, force: true })
	})

	function featureCounts(path: string): number[] {
		const out = spawnSync('ogrinfo', ['-ro', '-al', '-so', path], { encoding: 'utf8' })
		expect(out.status, out.stderr).toBe(0)
		return [...out.stdout.matchAll(/Feature Count: (\d+)/g)].map((match) => Number(match[1]))
	}

	it('reads every GPX, KML and GeoJSON with the right number of objects and points', async () => {
		const files = await unzip(
			await download(adminCookie, 'data=traces,poi,zones&names=1', operationId),
		)
		const counts: Record<string, number[]> = {}
		for (const [name, content] of Object.entries(files)) {
			if (name.endsWith('.txt')) continue
			const path = join(work, name.replace('/', '_'))
			await writeFile(path, content)
			counts[name] = featureCounts(path)
		}
		// GPX layers: waypoints, routes, tracks, route_points, track_points.
		expect(counts['traces/VSAV-Alpha.gpx']).toEqual([0, 0, 1, 0, 3])
		const crewTrace = Object.keys(counts).find((name) => name.startsWith('traces/Zoe-Temoin'))
		expect(counts[crewTrace ?? '']).toEqual([0, 0, 1, 0, 1])
		expect(counts['traces.geojson']).toEqual([2])
		// Every position is a vertex; the lone position of a Moyen is repeated.
		const traces = JSON.parse(files['traces.geojson'] ?? '') as {
			features: Array<{ geometry: { coordinates: unknown[] }; properties: { debut: string } }>
		}
		expect(traces.features.map((feature) => feature.geometry.coordinates.length).sort()).toEqual([
			2, 3,
		])
		expect(traces.features.map((feature) => feature.properties.debut).sort()).toEqual([
			'2026-12-20T08:01:00.000000Z',
			'2026-12-20T08:04:00.000000Z',
		])
		expect(counts['poi.kml']).toEqual([1])
		expect(counts['poi.geojson']).toEqual([1])
		expect(counts['zones.kml']).toEqual([1])
		expect(counts['zones.geojson']).toEqual([1])
	})
})
