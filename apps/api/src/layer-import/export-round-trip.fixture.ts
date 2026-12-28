import { resolveLayerStyle } from '@faufil/domain'
import { appRouter, createCallerFactory } from '@faufil/shared'
import { expect } from 'vitest'

import type { createLayerImportService } from './service'

const createCaller = createCallerFactory(appRouter)

// The Calque tree the GeoJSON round-trip tests export and import back.
interface RoundTrip {
	caller: ReturnType<typeof createCaller>
	service: ReturnType<typeof createLayerImportService>
	operationId: string
	userId: string
}

export function roundTripHelpers({ caller, service, operationId, userId }: RoundTrip) {
	async function seedTree(name: string) {
		const root = await caller.layer.create({ operationId, name, color: '#6d28d9' })
		const sectors = await caller.layer.create({
			operationId,
			parentLayerId: root.id,
			name: 'Secteurs de comptage',
			fillOpacity: 16,
		})
		await caller.layer.createFeature({
			layerId: root.id,
			geometry: { type: 'Point', coordinates: [4.95, 45.85] },
			name: 'Point d’écoute 5',
			description: 'Au bord de l’étang',
			properties: { espece: 'héron', effectif: '12', surface: '12.5', cp: '01000' },
		})
		await caller.layer.createFeature({
			layerId: sectors.id,
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[4.9, 45.8],
						[5, 45.8],
						[5, 45.9],
						[4.9, 45.8],
					],
				],
			},
			name: 'Secteur A',
			color: '#a16207',
			strokeWidth: 4,
		})
		await caller.layer.createFeature({
			layerId: sectors.id,
			geometry: {
				type: 'LineString',
				coordinates: [
					[4.91, 45.81],
					[4.99, 45.89],
				],
			},
		})
		return root.id
	}

	async function importBack(file: unknown, name: string) {
		const { stageId, summary } = await service.summarizeUpload({
			operationId,
			userId: userId,
			fileName: 'comptage-2026-12-20.geojson',
			data: new TextEncoder().encode(JSON.stringify(file)),
		})
		expect(summary.attributes.sort()).toEqual(['cp', 'effectif', 'espece', 'surface'])
		const result = await service.commit({
			stageId,
			operationId,
			userId: userId,
			target: { name },
			perimeterOnly: false,
		})
		return result.layerId
	}

	async function describeSubtree(rootId: string) {
		const tree = await caller.layer.tree({ operationId })
		const subLayers = tree.layers.filter((l) => l.parentLayerId === rootId)
		const objects = (layerId: string) =>
			tree.features
				.filter((f) => f.layerId === layerId)
				.map((f) => ({
					geometry: f.geometry,
					name: f.name,
					description: f.description,
					properties: f.properties,
					style: resolveLayerStyle(tree.layers, f.layerId, f),
				}))
				.sort((a, b) => a.name.localeCompare(b.name))
		return {
			objects: objects(rootId),
			subLayers: subLayers.map((l) => ({ name: l.name, objects: objects(l.id) })),
		}
	}

	return { seedTree, importBack, describeSubtree }
}
