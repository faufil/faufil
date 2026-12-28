// A layer import in a trial: refused as soon as the source is read when it
// weighs more than the room left, then again once converted. Real GDAL, real database.
import { spawnSync } from 'node:child_process'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { db, eq, layerFeatures, layerLinks, layers, organizations, pool } from '@faufil/db'
import { LayerImportError, TRIAL_MAX_STORAGE_BYTES, generateId } from '@faufil/domain'
import { organizationStorageUsage } from '@faufil/shared'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportService } from './service'

const hasGdal = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

function pointsGeoJson(count: number): Uint8Array {
	return new TextEncoder().encode(
		JSON.stringify({
			type: 'FeatureCollection',
			features: Array.from({ length: count }, (_, i) => ({
				type: 'Feature',
				properties: { name: `Point ${i}` },
				geometry: { type: 'Point', coordinates: [2 + i / 1000, 48 + i / 1000] },
			})),
		}),
	)
}

// Five Objets at most; more makes a Calque lié.
const THRESHOLD = 5

describe.skipIf(!hasGdal)('layer import against the trial storage limit', () => {
	let work: string
	let service: ReturnType<typeof createLayerImportService>
	let userId: string
	let organizationId: string
	let operationId: string

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'layer-storage-test-'))
		service = createLayerImportService({
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
			threshold: THRESHOLD,
		})
		const signedUp = await signUpAndAuthenticate()
		userId = signedUp.userId
		const org = await createOrganizationAs(signedUp.ctx)
		organizationId = org.id
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
		const operation = await createCaller(signedUp.ctx).operation.create({
			name: 'Essai calques',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id
	}, 60_000)

	afterAll(async () => {
		await service.dispose()
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	// Leaves exactly `remaining` bytes of room, whatever the Operation holds already.
	let fillerId: string | null = null
	async function leaveRoom(remaining: number) {
		if (fillerId) await db.delete(layers).where(eq(layers.id, fillerId))
		const used = (await organizationStorageUsage(organizationId)).totalBytes
		fillerId = generateId()
		await db.insert(layers).values({ id: fillerId, operationId, name: 'Remplissage' })
		await db.insert(layerLinks).values({
			layerId: fillerId,
			operationId,
			sourceKind: 'file',
			sourceFormat: 'geojson',
			sizeBytes: TRIAL_MAX_STORAGE_BYTES - used - remaining,
			status: 'ready',
		})
	}

	async function refusalOf(promise: Promise<unknown>) {
		const error = await promise.then(
			() => null,
			(caught: unknown) => caught,
		)
		expect(error).toBeInstanceOf(LayerImportError)
		return error as LayerImportError
	}

	const upload = (data: Uint8Array) =>
		service.summarizeUpload({ operationId, userId, fileName: 'points.geojson', data })

	async function linkOf(layerId: string) {
		await service.idle()
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
		return link
	}

	it('refuses a source heavier than the room left as soon as it is read, keeping nothing', async () => {
		const data = pointsGeoJson(3)
		await leaveRoom(data.byteLength - 1)
		const error = await refusalOf(upload(data))
		expect(error.code).toBe('storage-limit')
		expect(error.details).toEqual({
			remainingBytes: data.byteLength - 1,
			requestedBytes: data.byteLength,
		})
		expect(error.message).toMatch(/^Ce calque prend .+ Mo\. Il reste .+ Mo\.$/)
		expect(await readdir(join(work, 'jobs'))).toEqual([])
	})

	it('refuses Objets whose geometry and attributes do not fit, writing none', async () => {
		const data = pointsGeoJson(3)
		await leaveRoom(data.byteLength)
		const { stageId } = await upload(data)
		await leaveRoom(50)
		const error = await refusalOf(
			service.commit({
				stageId,
				operationId,
				userId,
				target: { name: 'Points' },
				perimeterOnly: false,
			}),
		)
		expect(error.code).toBe('storage-limit')
		expect(
			await db.select().from(layerFeatures).where(eq(layerFeatures.operationId, operationId)),
		).toEqual([])
	})

	it('fails a Calque lié whose conversion goes past the limit, its file gone from the disk', async () => {
		// A first conversion with room to spare tells how much the file weighs.
		const data = pointsGeoJson(THRESHOLD + 1)
		await leaveRoom(TRIAL_MAX_STORAGE_BYTES / 2)
		const probe = await upload(data)
		const probed = await service.commit({
			stageId: probe.stageId,
			operationId,
			userId,
			target: { name: 'Sonde' },
			perimeterOnly: false,
		})
		const pmtilesBytes = (await linkOf(probed.layerId))?.sizeBytes ?? 0
		await db.delete(layers).where(eq(layers.id, probed.layerId))
		expect(pmtilesBytes).toBeGreaterThan(data.byteLength)

		await leaveRoom(data.byteLength)
		const { stageId } = await upload(data)
		const result = await service.commit({
			stageId,
			operationId,
			userId,
			target: { name: 'Trop gros' },
			perimeterOnly: false,
		})
		expect(result.kind).toBe('linked')
		const link = await linkOf(result.layerId)
		expect(link).toMatchObject({ status: 'failed', fileRef: null, sizeBytes: 0 })
		expect(link?.errorMessage).toMatch(/^Ce calque prend .+ Mo\. Il reste .+ Mo\.$/)
		await service.idle()
		expect(
			(await readdir(join(work, 'layers'))).filter((name) => name.includes(result.layerId)),
		).toEqual([])
	})

	it('counts a refreshed Calque lié net of the version it replaces', async () => {
		const data = pointsGeoJson(THRESHOLD + 1)
		await leaveRoom(TRIAL_MAX_STORAGE_BYTES / 2)
		const { stageId } = await upload(data)
		const { layerId } = await service.commit({
			stageId,
			operationId,
			userId,
			target: { name: 'Actualisé' },
			perimeterOnly: false,
		})
		const before = await linkOf(layerId)
		expect(before?.status).toBe('ready')

		// Less room than the whole file: the same file again only replaces what the link already
		// takes. Half of it spare, since two conversions can differ by a few bytes of metadata.
		await leaveRoom(Math.floor((before?.sizeBytes ?? 0) / 2))
		await service.refresh({
			layerId,
			operationId,
			userId,
			upload: { fileName: 'points.geojson', data },
		})
		const after = await linkOf(layerId)
		expect(after?.status).toBe('ready')
		expect(after?.fileRef).not.toBe(before?.fileRef)
	})
})
