import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, db, eq, layerFeatures, layerLinks, pool } from '@faufil/db'
import { equalCountSteps, numberValues } from '@faufil/domain'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createLayerImportService } from './service'

// A Calque lié keeps the steps of its number attributes, computed by the
// server at conversion and on « Actualiser », the same as the App PC computes
// them for Objets de calque of the same values.
const hasGdal = spawnSync('ogr2ogr', ['--version']).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)

// `nids` spread over 0..999, each of the 400 values `copies` times.
function pointsWithNids(copies: number) {
	const features = Array.from({ length: 400 * copies }, (_, i) => ({
		type: 'Feature',
		properties: { name: `P${i}`, nids: (Math.floor(i / copies) * 37) % 1000, kind: 'nid' },
		geometry: { type: 'Point', coordinates: [4.9 + (i % 100) / 1000, 45.8 + i / 1e6] },
	}))
	return new TextEncoder().encode(JSON.stringify({ type: 'FeatureCollection', features }))
}

describe.skipIf(!hasGdal)('number steps of a Calque lié', () => {
	let work: string
	let operationId: string
	let userId: string
	let service: ReturnType<typeof createLayerImportService>

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'layer-steps-test-'))
		service = createLayerImportService({
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
		})
		const email = `layer-steps-${crypto.randomUUID()}@example.test`
		const password = 'correct-horse-battery-staple'
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Steps' } })
		userId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		const cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const ctx = { session: await auth.api.getSession({ headers: new Headers({ cookie }) }) }
		const caller = createCaller(ctx as Context)
		const org = await caller.organization.create({
			name: 'Steps',
			tag: `ST-${crypto.randomUUID()}`,
		})
		const operation = await caller.operation.create({
			name: 'Steps Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id
	}, 120_000)

	afterAll(async () => {
		await service.dispose()
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	async function importFile(data: Uint8Array, name: string) {
		const { stageId } = await service.summarizeUpload({
			operationId,
			userId,
			fileName: `${name}.geojson`,
			data,
		})
		const result = await service.commit({
			stageId,
			operationId,
			userId,
			target: { name },
			perimeterOnly: false,
		})
		await service.idle()
		return result
	}

	it('a file of more than 2 000 objects gets the steps of a small file of the same distribution', async () => {
		const small = await importFile(pointsWithNids(1), 'petit')
		expect(small.kind).toBe('features')
		const features = await db
			.select({ properties: layerFeatures.properties })
			.from(layerFeatures)
			.where(eq(layerFeatures.layerId, small.layerId))
		const smallValues = numberValues(features, 'nids')
		expect(smallValues).toHaveLength(400)

		const large = await importFile(pointsWithNids(6), 'grand')
		expect(large.kind).toBe('linked')
		const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, large.layerId))
		expect(link?.status).toBe('ready')
		expect(Object.keys(link?.numberSteps ?? {})).toEqual(['nids'])
		for (let count = 2; count <= 9; count += 1) {
			expect(link?.numberSteps?.nids?.[String(count)]?.breaks).toEqual(
				equalCountSteps(smallValues, count).breaks,
			)
		}
		expect(link?.numberSteps?.nids?.['5']?.counts).toEqual([480, 480, 480, 480, 480])

		// « Actualiser » computes them again from the new file.
		await service.refresh({
			layerId: large.layerId,
			operationId,
			userId,
			upload: { fileName: 'grand.geojson', data: pointsWithNids(7) },
		})
		await service.idle()
		const [refreshed] = await db
			.select()
			.from(layerLinks)
			.where(eq(layerLinks.layerId, large.layerId))
		expect(refreshed?.status).toBe('ready')
		expect(refreshed?.numberSteps?.nids?.['5']).toEqual({
			breaks: equalCountSteps(smallValues, 5).breaks,
			counts: [560, 560, 560, 560, 560],
		})
	}, 300_000)
})
