import {
	asc,
	db,
	eq,
	layerFeatures,
	layerLinks,
	layers,
	mapLayers,
	poiTypes,
	pointsOfInterest,
	zoneTypes,
	zones,
} from '@faufil/db'
import {
	convertLayerFeatureInputSchema,
	countLayerSubtree,
	createLayerFeatureInputSchema,
	createLayerInputSchema,
	describeConvertedFeature,
	generateId,
	layerDeletionCountSchema,
	layerFeatureSchema,
	layerSchema,
	layerTreeSchema,
	moveLayerItemInputSchema,
	nextPosition,
	renumber,
	updateLayerFeatureInputSchema,
	updateLayerInputSchema,
	updateLayerSourceInputSchema,
	wouldCreateLayerCycle,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole, requireOperationRole } from '../authorization'
import { reportBackgroundFailure } from '../background-task'
import { insertReturning, requireEntityInOperation, requireRow } from '../db-helpers'
import { recomputeAssignmentsCrossingDangerousPoi } from '../poi-assignment-routing'
import { computeAndStoreReverseGeocode } from '../poi-geocoding'
import { layerTreeForUser } from '../public-link-layer-scope'
import { emitLayerChanged, emitPoiCreated, emitZoneCreated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import { recomputeIfBlockingZone } from '../zone-recompute'
import { exportLayerProcedure } from './layer-export'

// /§9 — the Operation's layer tree. Read: any Operation member
// (Observer included) and the public-link service account, which is an
// `operationMembers` row like any other. An Operation without an owner has no rows.
// Write: Admin and Éditeur of the Operation, whatever their Organization
// (a Calque belongs to the Operation, not to an Organization's Assets). The one
// exception is a tile address, which stays Admin-only in `mapLayer.create`/
// `update` (the browser calls that URL directly).
async function requireLayerWriteScope(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
) {
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
}

async function requireLayer(id: string) {
	const [layer] = await db.select().from(layers).where(eq(layers.id, id))
	if (!layer) throw new TRPCError({ code: 'NOT_FOUND' })
	return layer
}

async function requireLayerInOperation(id: string, operationId: string) {
	return requireEntityInOperation(db.select().from(layers).where(eq(layers.id, id)), operationId)
}

// A Calque lié mirrors its source: no Objet is written into it.
async function requireNotLinked(layerId: string) {
	const [link] = await db.select().from(layerLinks).where(eq(layerLinks.layerId, layerId))
	if (link) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'A linked layer is read-only.' })
	}
}

// `ids` with `id` placed at `index` (clamped; omitted = last), `id` removed from
// wherever it was first.
function placeAt(ids: string[], id: string, index: number | undefined): string[] {
	const others = ids.filter((other) => other !== id)
	const at = index === undefined ? others.length : Math.min(index, others.length)
	return [...others.slice(0, at), id, ...others.slice(at)]
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function renumberLayers(tx: Tx, orderedIds: string[]) {
	for (const { id, position } of renumber(orderedIds)) {
		await tx.update(layers).set({ position }).where(eq(layers.id, id))
	}
}

async function renumberFeatures(tx: Tx, orderedIds: string[]) {
	for (const { id, position } of renumber(orderedIds)) {
		await tx.update(layerFeatures).set({ position }).where(eq(layerFeatures.id, id))
	}
}

async function renumberSources(tx: Tx, orderedIds: string[]) {
	for (const { id, position } of renumber(orderedIds)) {
		await tx.update(mapLayers).set({ position }).where(eq(mapLayers.id, id))
	}
}

function hasChanges(changes: Record<string, unknown>): boolean {
	return Object.values(changes).some((value) => value !== undefined)
}

export const layerRouter = router({
	// The whole tree of one Operation in a single round trip: Calques, Objets de
	// calque and Sources raster. Ordering inside a parent is by `position`.
	tree: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(layerTreeSchema)
		.query(async ({ ctx, input }) => {
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role) throw new TRPCError({ code: 'FORBIDDEN' })

			const [layerRows, featureRows, sourceRows] = await Promise.all([
				db
					.select()
					.from(layers)
					.where(eq(layers.operationId, input.operationId))
					.orderBy(asc(layers.position), asc(layers.createdAt), asc(layers.id)),
				db
					.select()
					.from(layerFeatures)
					.where(eq(layerFeatures.operationId, input.operationId))
					.orderBy(
						asc(layerFeatures.position),
						asc(layerFeatures.createdAt),
						asc(layerFeatures.id),
					),
				db
					.select()
					.from(mapLayers)
					.where(eq(mapLayers.operationId, input.operationId))
					.orderBy(asc(mapLayers.position), asc(mapLayers.createdAt), asc(mapLayers.id)),
			])
			const tree = { layers: layerRows, features: featureRows, sources: sourceRows }
			return layerTreeForUser(ctx.session.user.id, tree) // The public link's default view.
		}),

	create: protectedProcedure
		.input(createLayerInputSchema)
		.output(layerSchema)
		.mutation(async ({ ctx, input }) => {
			await requireLayerWriteScope(ctx.session, input.operationId)
			const parentLayerId = input.parentLayerId ?? null
			if (parentLayerId) await requireLayerInOperation(parentLayerId, input.operationId)

			const siblings = await db
				.select({ position: layers.position, parentLayerId: layers.parentLayerId })
				.from(layers)
				.where(eq(layers.operationId, input.operationId))
			const row = await insertReturning(
				db
					.insert(layers)
					.values({
						id: generateId(),
						operationId: input.operationId,
						parentLayerId,
						name: input.name,
						position: nextPosition(
							siblings.filter((s) => s.parentLayerId === parentLayerId).map((s) => s.position),
						),
						color: input.color ?? null,
						strokeWidth: input.strokeWidth ?? null,
						fillOpacity: input.fillOpacity ?? null,
						defaultVisible: input.defaultVisible ?? true,
						createdByUserId: ctx.session.user.id,
					})
					.returning(),
			)

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'LAYER_CREATED',
				description: `Calque « ${row.name} » créé.`,
				visibility: 'OPERATION',
				targetType: 'layer',
				targetId: row.id,
			})
			emitLayerChanged(row.operationId)
			return row
		}),

	// Rename, style and default visibility. A style field set to null goes back
	// to inherited.
	update: protectedProcedure
		.input(updateLayerInputSchema)
		.output(layerSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireLayer(input.id)
			await requireLayerWriteScope(ctx.session, existing.operationId)

			const { id, ...changes } = input
			if (!hasChanges(changes)) return existing
			const [row] = await db.update(layers).set(changes).where(eq(layers.id, id)).returning()
			emitLayerChanged(existing.operationId)
			return requireRow(row)
		}),

	// Change parent and/or rank of a Calque, an Objet or a Source raster. A
	// Calque never goes under itself or one of its descendants.
	move: protectedProcedure
		.input(moveLayerItemInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const target = input.parentLayerId

			if (input.kind === 'layer') {
				const moved = await requireLayer(input.id)
				await requireLayerWriteScope(ctx.session, moved.operationId)
				if (target) await requireLayerInOperation(target, moved.operationId)

				const all = await db
					.select({ id: layers.id, parentLayerId: layers.parentLayerId })
					.from(layers)
					.where(eq(layers.operationId, moved.operationId))
				if (wouldCreateLayerCycle(all, moved.id, target)) {
					throw new TRPCError({
						code: 'BAD_REQUEST',
						message: 'A layer cannot be moved into itself or one of its descendants.',
					})
				}

				const siblings = await db
					.select({ id: layers.id, parentLayerId: layers.parentLayerId })
					.from(layers)
					.where(eq(layers.operationId, moved.operationId))
					.orderBy(asc(layers.position), asc(layers.createdAt), asc(layers.id))
				const ordered = placeAt(
					siblings.filter((s) => s.parentLayerId === target).map((s) => s.id),
					moved.id,
					input.index,
				)
				await db.transaction(async (tx) => {
					await tx.update(layers).set({ parentLayerId: target }).where(eq(layers.id, moved.id))
					await renumberLayers(tx, ordered)
				})

				const destination = target ? `« ${(await requireLayer(target)).name} »` : 'la racine'
				logSystemEvent({
					operationId: moved.operationId,
					actorId: ctx.session.user.id,
					code: 'LAYER_MOVED',
					description: `Calque « ${moved.name} » déplacé vers ${destination}.`,
					visibility: 'OPERATION',
					targetType: 'layer',
					targetId: moved.id,
				})
				emitLayerChanged(moved.operationId)
				return
			}

			if (input.kind === 'feature') {
				const [moved] = await db.select().from(layerFeatures).where(eq(layerFeatures.id, input.id))
				if (!moved) throw new TRPCError({ code: 'NOT_FOUND' })
				await requireLayerWriteScope(ctx.session, moved.operationId)
				// An Objet lives in a Calque, not at the root.
				if (!target) {
					throw new TRPCError({
						code: 'BAD_REQUEST',
						message: 'A feature must live in a layer.',
					})
				}
				await requireLayerInOperation(target, moved.operationId)
				await requireNotLinked(target)

				const siblings = await db
					.select({ id: layerFeatures.id })
					.from(layerFeatures)
					.where(eq(layerFeatures.layerId, target))
					.orderBy(asc(layerFeatures.position), asc(layerFeatures.createdAt), asc(layerFeatures.id))
				const ordered = placeAt(
					siblings.map((s) => s.id),
					moved.id,
					input.index,
				)
				await db.transaction(async (tx) => {
					await tx
						.update(layerFeatures)
						.set({ layerId: target })
						.where(eq(layerFeatures.id, moved.id))
					await renumberFeatures(tx, ordered)
				})
				emitLayerChanged(moved.operationId)
				return
			}

			const [moved] = await db.select().from(mapLayers).where(eq(mapLayers.id, input.id))
			if (!moved) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireLayerWriteScope(ctx.session, moved.operationId)
			if (target) await requireLayerInOperation(target, moved.operationId)

			const siblings = await db
				.select({ id: mapLayers.id, layerId: mapLayers.layerId })
				.from(mapLayers)
				.where(eq(mapLayers.operationId, moved.operationId))
				.orderBy(asc(mapLayers.position), asc(mapLayers.createdAt), asc(mapLayers.id))
			const ordered = placeAt(
				siblings.filter((s) => s.layerId === target).map((s) => s.id),
				moved.id,
				input.index,
			)
			await db.transaction(async (tx) => {
				await tx.update(mapLayers).set({ layerId: target }).where(eq(mapLayers.id, moved.id))
				await renumberSources(tx, ordered)
			})
			emitLayerChanged(moved.operationId)
		}),

	// Deletes a Calque with its whole subtree (sub-Calques, Objets, Sources, by
	// cascade) and returns what went with it, the number the confirmation dialog
	// shows.
	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(layerDeletionCountSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireLayer(input.id)
			await requireLayerWriteScope(ctx.session, existing.operationId)

			const count = await db.transaction(async (tx) => {
				const [layerRows, featureRows, sourceRows] = await Promise.all([
					tx
						.select({ id: layers.id, parentLayerId: layers.parentLayerId })
						.from(layers)
						.where(eq(layers.operationId, existing.operationId)),
					tx
						.select({ layerId: layerFeatures.layerId })
						.from(layerFeatures)
						.where(eq(layerFeatures.operationId, existing.operationId)),
					tx
						.select({ layerId: mapLayers.layerId })
						.from(mapLayers)
						.where(eq(mapLayers.operationId, existing.operationId)),
				])
				const result = countLayerSubtree(layerRows, featureRows, sourceRows, existing.id)
				// Foreign keys cascade through the subtree.
				await tx.delete(layers).where(eq(layers.id, existing.id))
				return result
			})

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'LAYER_DELETED',
				description: `Calque « ${existing.name} » supprimé (${count.layers} sous-calque(s), ${count.features} objet(s), ${count.sources} source(s)).`,
				visibility: 'OPERATION',
				targetType: 'layer',
				targetId: existing.id,
			})
			emitLayerChanged(existing.operationId)
			return count
		}),

	export: exportLayerProcedure,

	// Show-by-default of a Source raster (its tile address: `mapLayer.update`, Admin).
	updateSource: protectedProcedure
		.input(updateLayerSourceInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [source] = await db.select().from(mapLayers).where(eq(mapLayers.id, input.id))
			if (!source) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireLayerWriteScope(ctx.session, source.operationId)
			await db
				.update(mapLayers)
				.set({ defaultVisible: input.defaultVisible })
				.where(eq(mapLayers.id, source.id))
			emitLayerChanged(source.operationId)
		}),

	createFeature: protectedProcedure
		.input(createLayerFeatureInputSchema)
		.output(layerFeatureSchema)
		.mutation(async ({ ctx, input }) => {
			const layer = await requireLayer(input.layerId)
			await requireLayerWriteScope(ctx.session, layer.operationId)
			await requireNotLinked(layer.id)

			const siblings = await db
				.select({ position: layerFeatures.position })
				.from(layerFeatures)
				.where(eq(layerFeatures.layerId, layer.id))
			const row = await insertReturning(
				db
					.insert(layerFeatures)
					.values({
						id: generateId(),
						operationId: layer.operationId,
						layerId: layer.id,
						geometry: input.geometry,
						name: input.name ?? '',
						description: input.description ?? '',
						properties: input.properties ?? {},
						color: input.color ?? null,
						strokeWidth: input.strokeWidth ?? null,
						fillOpacity: input.fillOpacity ?? null,
						position: nextPosition(siblings.map((s) => s.position)),
						createdByUserId: ctx.session.user.id,
					})
					.returning(),
			)
			emitLayerChanged(layer.operationId)
			return row
		}),

	updateFeature: protectedProcedure
		.input(updateLayerFeatureInputSchema)
		.output(layerFeatureSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(layerFeatures).where(eq(layerFeatures.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireLayerWriteScope(ctx.session, existing.operationId)

			const { id, ...changes } = input
			if (!hasChanges(changes)) return existing
			const [row] = await db
				.update(layerFeatures)
				.set(changes)
				.where(eq(layerFeatures.id, id))
				.returning()
			emitLayerChanged(existing.operationId)
			return requireRow(row)
		}),

	deleteFeature: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(layerFeatures).where(eq(layerFeatures.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireLayerWriteScope(ctx.session, existing.operationId)
			await db.delete(layerFeatures).where(eq(layerFeatures.id, existing.id))
			emitLayerChanged(existing.operationId)
		}),

	// A point becomes a POI of the chosen Type, a polygon a Zone of the chosen
	// Type; the Objet is removed in the same transaction. A line is refused.
	// POI and Zone have no description column: the Objet's description and its
	// « clé : valeur » attributes are kept in the Journal entry of the conversion.
	convertFeature: protectedProcedure
		.input(convertLayerFeatureInputSchema)
		.output(z.object({ kind: z.enum(['poi', 'zone']), id: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [feature] = await db.select().from(layerFeatures).where(eq(layerFeatures.id, input.id))
			if (!feature) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireLayerWriteScope(ctx.session, feature.operationId)

			const name = feature.name.trim() || 'Objet converti'
			const details = describeConvertedFeature(feature.description, feature.properties)
			const detailsSuffix = details === '' ? '' : `\n${details}`
			const geometry = feature.geometry

			if (geometry.type === 'LineString') {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'A line cannot be converted into a POI or a Zone.',
				})
			}

			if (geometry.type === 'Point') {
				if (!input.poiTypeId) {
					throw new TRPCError({ code: 'BAD_REQUEST', message: 'A POI Type is required.' })
				}
				const poiType = await requireEntityInOperation(
					db.select().from(poiTypes).where(eq(poiTypes.id, input.poiTypeId)),
					feature.operationId,
				)
				const [lon, lat] = geometry.coordinates
				const poi = await db.transaction(async (tx) => {
					const [created] = await tx
						.insert(pointsOfInterest)
						.values({
							id: generateId(),
							operationId: feature.operationId,
							name,
							poiTypeId: poiType.id,
							lat,
							lon,
							dangerous: poiType.dangerous,
						})
						.returning()
					await tx.delete(layerFeatures).where(eq(layerFeatures.id, feature.id))
					return requireRow(created)
				})

				logSystemEvent({
					operationId: feature.operationId,
					actorId: ctx.session.user.id,
					code: 'LAYER_FEATURE_CONVERTED',
					description: `Objet « ${name} » converti en POI.${detailsSuffix}`,
					visibility: 'OPERATION',
					targetType: 'poi',
					targetId: poi.id,
					targetLabel: poi.name,
				})
				emitLayerChanged(feature.operationId)
				emitPoiCreated(poi)
				computeAndStoreReverseGeocode(poi.id, { lat, lon }).catch((error) =>
					reportBackgroundFailure('poi.reverse-geocode', { poiId: poi.id }, error),
				)
				if (poi.dangerous) {
					recomputeAssignmentsCrossingDangerousPoi(poi.operationId, {
						id: poi.id,
						lat,
						lon,
					}).catch((error) =>
						reportBackgroundFailure('poi.recompute-crossing-dangerous', { poiId: poi.id }, error),
					)
				}
				return { kind: 'poi' as const, id: poi.id }
			}

			if (!input.zoneTypeId) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'A Zone Type is required.' })
			}
			const zoneType = await requireEntityInOperation(
				db.select().from(zoneTypes).where(eq(zoneTypes.id, input.zoneTypeId)),
				feature.operationId,
			)
			const zone = await db.transaction(async (tx) => {
				const [created] = await tx
					.insert(zones)
					.values({
						id: generateId(),
						operationId: feature.operationId,
						name,
						type: zoneType.defaultKind,
						zoneTypeId: zoneType.id,
						geometry,
					})
					.returning()
				await tx.delete(layerFeatures).where(eq(layerFeatures.id, feature.id))
				return requireRow(created)
			})

			logSystemEvent({
				operationId: feature.operationId,
				actorId: ctx.session.user.id,
				code: 'LAYER_FEATURE_CONVERTED',
				description: `Objet « ${name} » converti en Zone.${detailsSuffix}`,
				visibility: 'OPERATION',
				targetType: 'zone',
				targetId: zone.id,
				targetLabel: zone.name,
			})
			emitLayerChanged(feature.operationId)
			emitZoneCreated(zone)
			recomputeIfBlockingZone(zone)
			return { kind: 'zone' as const, id: zone.id }
		}),
})
