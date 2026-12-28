import { and, db, eq, layerLinks, logEntries, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function setup() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)

	async function memberCaller(role: 'EDITOR' | 'OBSERVER') {
		const { ctx, userId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, userId, 'EDITOR')
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		return createCaller(ctx)
	}

	return { operation, admin, memberCaller }
}

const point = { type: 'Point' as const, coordinates: [4.95, 45.85] as [number, number] }
const line = {
	type: 'LineString' as const,
	coordinates: [
		[4.9, 45.8],
		[5, 45.9],
	] as [number, number][],
}

describe('layer.export', () => {
	it('returns the Calque and its sub-Calques as GeoJSON and writes it into the Journal', async () => {
		const { operation, admin, memberCaller } = await setup()
		const editor = await memberCaller('EDITOR')
		const root = await admin.layer.create({
			operationId: operation.id,
			name: 'Comptage Wetlands',
			color: '#6d28d9',
		})
		const sectors = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: root.id,
			name: 'Secteurs de comptage',
		})
		const linked = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: root.id,
			name: 'Haies',
		})
		await db.insert(layerLinks).values({
			layerId: linked.id,
			operationId: operation.id,
			sourceKind: 'file',
			sourceFormat: 'geojson',
			status: 'ready',
		})
		const outside = await admin.layer.create({ operationId: operation.id, name: 'Autre' })
		await admin.layer.createFeature({
			layerId: root.id,
			geometry: point,
			name: 'Point d’écoute 5',
			properties: { espece: 'héron' },
		})
		await admin.layer.createFeature({ layerId: sectors.id, geometry: line, strokeWidth: 5 })
		await admin.layer.createFeature({ layerId: outside.id, geometry: point })

		const geojson = await editor.layer.export({ id: root.id })
		expect(geojson.name).toBe('Comptage Wetlands')
		expect(geojson.features).toHaveLength(2)
		expect(geojson.features[0]?.properties).toMatchObject({
			espece: 'héron',
			faufil_calque: 'Comptage Wetlands',
			faufil_nom: 'Point d’écoute 5',
			faufil_couleur: '#6d28d9',
		})
		expect(geojson.features[1]?.properties).toMatchObject({
			faufil_calque: 'Comptage Wetlands / Secteurs de comptage',
			faufil_couleur: '#6d28d9',
			faufil_epaisseur: 5,
		})

		const [entry] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'LAYER_EXPORTED')))
		expect(entry?.content).toBe('Calque « Comptage Wetlands » exporté en GeoJSON (2 objet(s)).')
	})

	it('is refused to an Observateur, and leaves no trace', async () => {
		const { operation, admin, memberCaller } = await setup()
		const observer = await memberCaller('OBSERVER')
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Secteurs' })

		await expect(observer.layer.export({ id: layer.id })).rejects.toThrow(/FORBIDDEN/)
		const entries = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operation.id), eq(logEntries.code, 'LAYER_EXPORTED')))
		expect(entries).toHaveLength(0)
	})
})
