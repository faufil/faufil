import { pool } from '@faufil/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	defaultZoneTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Caller = ReturnType<typeof createCaller>

interface Ids {
	organizationId: string
	operationId: string
	assetId: string
	assetTypeId: string
	assetTypeTemplateId: string
	poiId: string
	poiTypeId: string
	poiTypeTemplateId: string
	zoneId: string
	zoneTypeId: string
	zoneTypeTemplateId: string
	mapLayerId: string
	mapLayerTemplateId: string
}

const layer = {
	name: 'Cadastre',
	sourceLabel: 'Etalab',
	urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
	attribution: '© Etalab, DGFiP',
	defaultOpacity: 60,
}

// One case per `update` procedure: the id it edits and a one-field change it accepts.
// `null` cases check that clearing a value counts as a change.
const cases: {
	name: string
	update: (caller: Caller, input: { id: string } & Record<string, unknown>) => Promise<unknown>
	id: (ids: Ids) => string
	change: Record<string, unknown>
}[] = [
	{
		name: 'organization',
		update: (c, i) => c.organization.update(i),
		id: (x) => x.organizationId,
		change: { logoUrl: null },
	},
	{
		name: 'operation',
		update: (c, i) => c.operation.update(i),
		id: (x) => x.operationId,
		change: { sosEnabled: false },
	},
	{
		name: 'asset',
		update: (c, i) => c.asset.update(i),
		id: (x) => x.assetId,
		change: { name: 'Ambulance 2' },
	},
	{
		name: 'assetType',
		update: (c, i) => c.assetType.update(i),
		id: (x) => x.assetTypeId,
		change: { name: 'Quad' },
	},
	{
		name: 'assetTypeTemplate',
		update: (c, i) => c.assetTypeTemplate.update(i),
		id: (x) => x.assetTypeTemplateId,
		change: { name: 'Quad' },
	},
	{
		name: 'poi',
		update: (c, i) => c.poi.update(i),
		id: (x) => x.poiId,
		change: { dangerous: true },
	},
	{
		name: 'poiType',
		update: (c, i) => c.poiType.update(i),
		id: (x) => x.poiTypeId,
		change: { color: '#0ea5e9' },
	},
	{
		name: 'poiTypeTemplate',
		update: (c, i) => c.poiTypeTemplate.update(i),
		id: (x) => x.poiTypeTemplateId,
		change: { color: '#0ea5e9' },
	},
	{
		name: 'zone',
		update: (c, i) => c.zone.update(i),
		id: (x) => x.zoneId,
		change: { name: 'Zone B' },
	},
	{
		name: 'zoneType',
		update: (c, i) => c.zoneType.update(i),
		id: (x) => x.zoneTypeId,
		change: { fillColor: null },
	},
	{
		name: 'zoneTypeTemplate',
		update: (c, i) => c.zoneTypeTemplate.update(i),
		id: (x) => x.zoneTypeTemplateId,
		change: { fillColor: null },
	},
	{
		name: 'mapLayer',
		update: (c, i) => c.mapLayer.update(i),
		id: (x) => x.mapLayerId,
		change: { legendUrl: null },
	},
	{
		name: 'mapLayerTemplate',
		update: (c, i) => c.mapLayerTemplate.update(i),
		id: (x) => x.mapLayerTemplateId,
		change: { name: 'Plan' },
	},
]

// An update with only `id` threw "No values to set" in Drizzle: a 500.
describe('update with no field', () => {
	let caller: Caller
	let ids: Ids

	beforeAll(async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		caller = createCaller(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const operationId = operation.id
		const poi = await caller.poi.create({
			operationId,
			name: 'Poste de secours',
			poiTypeId: await defaultPoiTypeId(ctx, operationId),
			lat: 48.85,
			lon: 2.35,
		})
		const zone = await caller.zone.create({
			operationId,
			name: 'Zone',
			type: 'information',
			zoneTypeId: await defaultZoneTypeId(ctx, operationId),
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[2.35, 48.85],
						[2.36, 48.85],
						[2.36, 48.86],
						[2.35, 48.85],
					],
				],
			},
		})
		const organizationId = org.id
		const [assetTypeTemplate] = await caller.assetTypeTemplate.list({ organizationId })
		const [poiTypeTemplate] = await caller.poiTypeTemplate.list({ organizationId })
		const [zoneTypeTemplate] = await caller.zoneTypeTemplate.list({ organizationId })
		if (!assetTypeTemplate || !poiTypeTemplate || !zoneTypeTemplate)
			throw new Error('no templates seeded')
		const mapLayer = await caller.mapLayer.create({ operationId, ...layer })
		const mapLayerTemplate = await caller.mapLayerTemplate.create({ organizationId, ...layer })
		ids = {
			organizationId,
			operationId,
			assetId: asset.id,
			assetTypeId: await defaultAssetTypeId(ctx, operationId),
			assetTypeTemplateId: assetTypeTemplate.id,
			poiId: poi.id,
			poiTypeId: await defaultPoiTypeId(ctx, operationId),
			poiTypeTemplateId: poiTypeTemplate.id,
			zoneId: zone.id,
			zoneTypeId: await defaultZoneTypeId(ctx, operationId),
			zoneTypeTemplateId: zoneTypeTemplate.id,
			mapLayerId: mapLayer.id,
			mapLayerTemplateId: mapLayerTemplate.id,
		}
	})

	it.each(cases)('update on $name answers BAD_REQUEST with only an id', async ({ update, id }) => {
		await expect(update(caller, { id: id(ids) })).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it.each(cases)('update on $name accepts a single field', async ({ update, id, change }) => {
		await expect(update(caller, { id: id(ids), ...change })).resolves.toBeDefined()
	})
})
