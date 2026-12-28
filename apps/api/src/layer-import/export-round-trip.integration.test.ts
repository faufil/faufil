import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auth, pool } from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { roundTripHelpers } from './export-round-trip.fixture'
import { createLayerImportService } from './service'
import { createSafeFetcher } from './ssrf'

// A Calque exported to GeoJSON and imported back, through the
// real GDAL read of the import, gives the same Objets in the same sub-Calques, with
// the same name, description, attributes and look.
const hasGdal = spawnSync('ogr2ogr', ['--version'], { encoding: 'utf8' }).status === 0
if (!hasGdal && process.env.CI) throw new Error('GDAL (ogr2ogr) is required for these tests')

const createCaller = createCallerFactory(appRouter)

describe.skipIf(!hasGdal)('GeoJSON export, then import', () => {
	let work: string
	let service: ReturnType<typeof createLayerImportService>
	let caller: ReturnType<typeof createCaller>
	let adminId: string
	let operationId: string

	beforeAll(async () => {
		work = await mkdtemp(join(tmpdir(), 'layer-export-test-'))
		service = createLayerImportService({
			fetcher: createSafeFetcher(() => false),
			layersDir: join(work, 'layers'),
			workRoot: join(work, 'jobs'),
		})
		const email = `layer-export-${crypto.randomUUID()}@example.test`
		const password = 'correct-horse-battery-staple'
		const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Export' } })
		adminId = signUp.user.id
		const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
		const cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0] as string
		const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
		caller = createCaller({ session } as Context)
		const org = await caller.organization.create({
			name: 'Export Org',
			tag: `EX-${crypto.randomUUID()}`,
		})
		const operation = await caller.operation.create({
			name: 'Export Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		operationId = operation.id
	}, 120_000)

	const helpers = () => roundTripHelpers({ caller, service, operationId, userId: adminId })

	afterAll(async () => {
		await service.dispose()
		await rm(work, { recursive: true, force: true })
		await pool.end()
	})

	it('gives back the same tree of Objets', async () => {
		const { seedTree, importBack, describeSubtree } = helpers()
		const rootId = await seedTree('Comptage')
		const exported = await caller.layer.export({ id: rootId })
		const properties = exported.features[0]?.properties ?? {}
		const keys = Object.keys(properties)
		expect(keys.filter((key) => key.startsWith('faufil_'))).toHaveLength(6)
		expect(keys.filter((key) => key.startsWith('navis_'))).toEqual([])
		// Numbers go out as numbers, a code like « 01000 » stays text.
		expect(properties).toMatchObject({ effectif: 12, surface: 12.5, cp: '01000' })

		const importedId = await importBack(exported, 'Comptage')
		const original = await describeSubtree(rootId)
		expect(await describeSubtree(importedId)).toEqual(original)
		expect(original.objects).toHaveLength(1)
		expect(original.subLayers[0]?.objects).toHaveLength(2)
	})

	// A file exported before the rename carries `navis_*` keys.
	it('gives back the same tree from a file with the former navis_ keys', async () => {
		const { seedTree, importBack, describeSubtree } = helpers()
		const rootId = await seedTree('Comptage ancien')
		const exported = await caller.layer.export({ id: rootId })
		const legacy = {
			...exported,
			features: exported.features.map((feature) => ({
				...feature,
				properties: Object.fromEntries(
					Object.entries(feature.properties).map(([key, value]) => [
						key.replace(/^faufil_/, 'navis_'),
						value,
					]),
				),
			})),
		}

		const importedId = await importBack(legacy, 'Comptage ancien')
		expect(await describeSubtree(importedId)).toEqual(await describeSubtree(rootId))
	})
})
