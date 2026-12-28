import { type db, eq, layerFeatures, layers } from '@faufil/db'
import {
	type LayerFeatureGeometry,
	type LayerStyle,
	generateId,
	nextPosition,
	resolveLayerStyle,
	styleOverridesFor,
} from '@faufil/domain'

// The Objets of an import written into their Calque. A file Faufil
// exported itself comes back as it left: each Objet goes into the
// sub-Calque its `faufil_calque` path names, re-created under the target, and keeps
// its description and its look (a style field only becomes an override where the
// Calque it lands in would not give the same value).

export interface ImportedObject {
	geometry: LayerFeatureGeometry
	name: string
	properties: Record<string, string>
	description: string
	style: Partial<LayerStyle>
	// From the exported Calque down; its first name stands for the target itself.
	layerPath: string[]
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const INSERT_BATCH = 500

export async function insertImportedObjects(
	tx: Tx,
	input: { operationId: string; userId: string; layerId: string; objects: ImportedObject[] },
): Promise<void> {
	const operationLayers = await tx
		.select({
			id: layers.id,
			parentLayerId: layers.parentLayerId,
			position: layers.position,
			color: layers.color,
			strokeWidth: layers.strokeWidth,
			fillOpacity: layers.fillOpacity,
		})
		.from(layers)
		.where(eq(layers.operationId, input.operationId))

	// One sub-Calque per path met in the file, created at its first Objet.
	const created = new Map<string, string>()
	async function layerFor(path: string[]): Promise<string> {
		let parentId = input.layerId
		for (let depth = 1; depth < path.length; depth++) {
			const key = JSON.stringify(path.slice(1, depth + 1))
			const known = created.get(key)
			if (known) {
				parentId = known
				continue
			}
			const id = generateId()
			const position = nextPosition(
				operationLayers.filter((l) => l.parentLayerId === parentId).map((l) => l.position),
			)
			await tx.insert(layers).values({
				id,
				operationId: input.operationId,
				parentLayerId: parentId,
				name: path[depth] || '—',
				position,
				createdByUserId: input.userId,
			})
			operationLayers.push({
				id,
				parentLayerId: parentId,
				position,
				color: null,
				strokeWidth: null,
				fillOpacity: null,
			})
			created.set(key, id)
			parentId = id
		}
		return parentId
	}

	const rows = []
	const nextByLayer = new Map<string, number>()
	for (const object of input.objects) {
		const layerId = await layerFor(object.layerPath)
		if (!nextByLayer.has(layerId)) {
			const existing = await tx
				.select({ position: layerFeatures.position })
				.from(layerFeatures)
				.where(eq(layerFeatures.layerId, layerId))
			nextByLayer.set(layerId, nextPosition(existing.map((row) => row.position)))
		}
		const position = nextByLayer.get(layerId) ?? 0
		nextByLayer.set(layerId, position + 1)
		rows.push({
			id: generateId(),
			operationId: input.operationId,
			layerId,
			geometry: object.geometry,
			name: object.name,
			description: object.description,
			properties: object.properties,
			...styleOverridesFor(object.style, resolveLayerStyle(operationLayers, layerId)),
			position,
			createdByUserId: input.userId,
		})
	}
	for (let from = 0; from < rows.length; from += INSERT_BATCH) {
		await tx.insert(layerFeatures).values(rows.slice(from, from + INSERT_BATCH))
	}
}
