import { asc, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function entriesWithPrefix(operationId: string, prefix: string) {
	const rows = await db
		.select()
		.from(logEntries)
		.where(eq(logEntries.operationId, operationId))
		.orderBy(asc(logEntries.createdAt))
	return rows.filter((row) => row.code?.startsWith(prefix))
}

// The Journal entries of an Operation whose code starts with `prefix`, once
// `count` of them are written (`logSystemEvent` is fire-and-forget). Reads again after a
// pause, so a gesture that should write nothing can't slip in after the count is reached.
async function journalEntries(operationId: string, prefix: string, count: number) {
	await waitFor(async () => {
		const matching = await entriesWithPrefix(operationId, prefix)
		return matching.length >= count ? matching : undefined
	})
	await new Promise((resolve) => setTimeout(resolve, 300))
	return entriesWithPrefix(operationId, prefix)
}

async function setup() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	return { ctx, userId, org, operation, asset, caller: createCaller(ctx) }
}

function expectCommonShape(
	rows: Awaited<ReturnType<typeof journalEntries>>,
	authorId: string,
	targetType: string,
) {
	for (const row of rows) {
		expect(row.kind).toBe('system')
		expect(row.authorId).toBe(authorId)
		expect(row.visibility).toBe('OPERATION')
		expect(row.level).toBe('1')
		expect(row.targetType).toBe(targetType)
	}
}

describe('Journal of an Operation’s structure', () => {
	it('team: create, rename and delete are journaled; a reorder or an unchanged name is not', async () => {
		const { caller, userId, org, operation } = await setup()
		const a = await caller.team.create({
			operationId: operation.id,
			organizationId: org.id,
			name: 'Alpha',
		})
		const b = await caller.team.create({
			operationId: operation.id,
			organizationId: org.id,
			name: 'Bravo',
		})
		const teamIds = (await caller.team.list({ operationId: operation.id })).map((t) => t.id)
		await caller.team.reorder({ operationId: operation.id, orderedIds: teamIds.reverse() })
		await caller.team.update({ id: a.id, name: 'Alpha' })
		await caller.team.update({ id: a.id, name: 'Alpha 2' })
		await caller.team.delete({ id: b.id })

		const rows = await journalEntries(operation.id, 'TEAM_', 4)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['TEAM_CREATED', 'Équipe « Alpha » créée.'],
			['TEAM_CREATED', 'Équipe « Bravo » créée.'],
			['TEAM_RENAMED', 'Équipe « Alpha » renommée en « Alpha 2 ».'],
			['TEAM_DELETED', 'Équipe « Bravo » supprimée.'],
		])
		expect(rows[3]?.targetId).toBe(b.id)
		expect(rows[3]?.targetLabel).toBe('Bravo')
		expectCommonShape(rows, userId, 'team')
	})

	it('tracker: create and delete are journaled, never with the secret', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Exercice',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const [assetType] = await caller.assetType.list({ operationId: operation.id })
		const status = statuses[0]
		if (!assetType || !status) throw new Error('catalogs not seeded')
		const asset = await caller.asset.create({
			name: 'VSAV 1',
			assetTypeId: assetType.id,
			organizationId: org.id,
			operationId: operation.id,
			statusId: status.id,
		})

		const tracker = await caller.tracker.create({
			operationId: operation.id,
			assetId: asset.id,
			label: 'Cible A',
			initialLat: 48.8,
			initialLon: 2.3,
		})
		await caller.tracker.delete({ trackerId: tracker.id })
		const spawned = await caller.tracker.spawnFakes({
			operationId: operation.id,
			count: 3,
			centerLat: 48.8,
			centerLon: 2.3,
			radiusMeters: 500,
		})

		const rows = await journalEntries(operation.id, 'TRACKER_', 3)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['TRACKER_CREATED', 'Balise « Cible A » créée.'],
			['TRACKER_DELETED', 'Balise « Cible A » supprimée.'],
			['TRACKER_CREATED', "3 Balise(s) d'exercice créée(s) avec leur Moyen."],
		])
		for (const secret of [tracker.secret, ...spawned.map((t) => t.secret)]) {
			expect(JSON.stringify(rows)).not.toContain(secret)
		}
		expect(rows.slice(0, 2).every((row) => row.targetId === tracker.id)).toBe(true)
		expectCommonShape(rows.slice(0, 2), userId, 'tracker')
	})

	it('mapLayer: create, update and delete of a Source raster are journaled; a reorder or an unchanged save is not', async () => {
		const { caller, userId, operation } = await setup()
		const tiles = {
			name: 'Cadastre',
			sourceLabel: 'Etalab',
			urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
			attribution: '© Etalab',
			defaultOpacity: 60,
		}
		const a = await caller.mapLayer.create({ operationId: operation.id, ...tiles })
		const b = await caller.mapLayer.create({ operationId: operation.id, ...tiles, name: 'IGN' })
		await caller.mapLayer.reorder({ operationId: operation.id, orderedIds: [b.id, a.id] })
		await caller.mapLayer.update({ id: a.id, ...tiles })
		await caller.mapLayer.update({ id: a.id, name: 'Cadastre 2' })
		await caller.mapLayer.delete({ id: b.id })

		const rows = await journalEntries(operation.id, 'MAP_LAYER_', 4)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['MAP_LAYER_CREATED', 'Source raster « Cadastre » créée.'],
			['MAP_LAYER_CREATED', 'Source raster « IGN » créée.'],
			['MAP_LAYER_UPDATED', 'Source raster « Cadastre 2 » modifiée.'],
			['MAP_LAYER_DELETED', 'Source raster « IGN » supprimée.'],
		])
		expectCommonShape(rows, userId, 'mapLayer')
	})

	it('poiType: create, update and delete are journaled; a reorder is not', async () => {
		const { caller, userId, operation } = await setup()
		const created = await caller.poiType.create({
			operationId: operation.id,
			name: 'Point d’eau',
			icon: 'Droplet',
			color: '#0ea5e9',
		})
		const ids = (await caller.poiType.list({ operationId: operation.id })).map((t) => t.id)
		await caller.poiType.reorder({ operationId: operation.id, orderedIds: ids.reverse() })
		await caller.poiType.update({ id: created.id, name: 'Point d’eau', color: '#0ea5e9' })
		await caller.poiType.update({ id: created.id, color: '#000000' })
		await caller.poiType.delete({ id: created.id })

		const rows = await journalEntries(operation.id, 'POI_TYPE_', 3)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['POI_TYPE_CREATED', 'Type de POI « Point d’eau » créé.'],
			['POI_TYPE_UPDATED', 'Type de POI « Point d’eau » modifié.'],
			['POI_TYPE_DELETED', 'Type de POI « Point d’eau » supprimé.'],
		])
		expectCommonShape(rows, userId, 'poiType')
	})

	it('zoneType: create, update and delete are journaled; a reorder is not', async () => {
		const { caller, userId, operation } = await setup()
		const created = await caller.zoneType.create({
			operationId: operation.id,
			name: 'Périmètre',
			strokeColor: '#ef4444',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const ids = (await caller.zoneType.list({ operationId: operation.id })).map((t) => t.id)
		await caller.zoneType.reorder({ operationId: operation.id, orderedIds: ids.reverse() })
		await caller.zoneType.update({ id: created.id, name: 'Périmètre 2' })
		await caller.zoneType.delete({ id: created.id })

		const rows = await journalEntries(operation.id, 'ZONE_TYPE_', 3)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['ZONE_TYPE_CREATED', 'Type de Zone « Périmètre » créé.'],
			['ZONE_TYPE_UPDATED', 'Type de Zone « Périmètre 2 » modifié.'],
			['ZONE_TYPE_DELETED', 'Type de Zone « Périmètre 2 » supprimé.'],
		])
		expectCommonShape(rows, userId, 'zoneType')
	})

	it('assetType: create, update and delete are journaled; a refused delete and a reorder are not', async () => {
		const { caller, userId, operation, asset } = await setup()
		const created = await caller.assetType.create({
			operationId: operation.id,
			name: 'Drone',
			icon: 'Plane',
			profile: 'aerial',
		})
		const ids = (await caller.assetType.list({ operationId: operation.id })).map((t) => t.id)
		await caller.assetType.reorder({ operationId: operation.id, orderedIds: ids.reverse() })
		await expect(caller.assetType.delete({ id: asset.assetTypeId })).rejects.toThrow()
		await caller.assetType.update({ id: created.id, name: 'Drone 2' })
		await caller.assetType.delete({ id: created.id })

		const rows = await journalEntries(operation.id, 'ASSET_TYPE_', 3)
		expect(rows.map((r) => [r.code, r.content])).toEqual([
			['ASSET_TYPE_CREATED', 'Type de Moyen « Drone » créé.'],
			['ASSET_TYPE_UPDATED', 'Type de Moyen « Drone 2 » modifié.'],
			['ASSET_TYPE_DELETED', 'Type de Moyen « Drone 2 » supprimé.'],
		])
		expect(rows.every((r) => r.targetId === created.id)).toBe(true)
		expectCommonShape(rows, userId, 'assetType')
	})
})
