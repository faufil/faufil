// What the person does in the App Coordination, read by the Application
// in one call it repeats every 5 seconds. Everything is read with the person's own
// procedures, as the Operation's Admin.
import { z } from 'zod/v4'

import { asJson, route } from './route'
import { layersSchema, poisSchema, zonesSchema } from './schemas'
import { trainingOperationPathSchema } from './training-action-schemas'
import { type InternalCaller, type PublicApiMeta, applicationProcedure } from './trpc'

const id = z.guid()
const instant = z.iso.datetime()
const at = instant.nullable()

const trainingStateSchema = z.object({
	operation: z.object({ id, status: z.enum(['PREPARING', 'ACTIVE', 'CLOSED']) }),
	statuses: z.array(
		z.object({ id, code: z.string().nullable(), label: z.string().nullable(), color: z.string() }),
	),
	assets: z.array(
		z.object({
			id,
			name: z.string(),
			teamId: id.nullable(),
			statusId: id,
			position: z
				.object({
					lat: z.number(),
					lon: z.number(),
					accuracy: z.number().nullable(),
					capturedAt: instant,
				})
				.nullable()
				.meta({ description: 'The last position, null before the first one.' }),
		}),
	),
	dispatches: z.array(
		z.object({
			id,
			assetId: id,
			poiId: id.nullable(),
			targetAssetId: id.nullable(),
			startedAt: instant,
			acknowledgedAt: at,
			arrivedAt: at,
			route: z
				.object({
					status: z.string(),
					geometry: z.unknown(),
					durationSeconds: z.number().nullable(),
					distanceMeters: z.number().nullable(),
				})
				.nullable(),
		}),
	),
	tours: z.array(
		z.object({ assetId: id, stops: z.array(z.object({ id, poiId: id, rank: z.number() })) }),
	),
	alerts: z.array(
		z.object({
			id,
			assetId: id,
			userId: z.string().nullable(),
			cause: z.string(),
			state: z.string(),
			openedAt: instant,
			acknowledgedAt: at.meta({ description: 'When the person took it in charge.' }),
			acknowledgedBy: z.string().nullable(),
			closedAt: at,
		}),
	),
	messages: z
		.array(
			z.object({
				id,
				authorId: z.string().nullable(),
				targetType: z.string(),
				targetTeamId: id.nullable(),
				targetAssetId: id.nullable(),
				text: z.string(),
				urgent: z.boolean(),
				createdAt: instant,
			}),
		)
		.meta({ description: 'The last 100 Messages, newest first.' }),
	pois: poisSchema.shape.pois,
	zones: zonesSchema.shape.zones,
	layers: layersSchema,
})

async function readAssets(internal: InternalCaller, operationId: string) {
	const [assets, positions] = await Promise.all([
		internal.asset.list({ operationId }),
		internal.position.listCurrent({ operationId }),
	])
	const byAsset = new Map(positions.map((position) => [position.assetId, position]))
	return assets.map((asset) => {
		const position = byAsset.get(asset.id)
		// The output schema keeps only the fields it names.
		return {
			...asset,
			position: position ? { ...position, capturedAt: position.lastCapturedAt } : null,
		}
	})
}

async function readDispatches(internal: InternalCaller, operationId: string) {
	const [dispatches, routes] = await Promise.all([
		internal.poiAssignment.listActive({ operationId }),
		internal.poiAssignment.listRoutes({ operationId }),
	])
	const byDispatch = new Map(routes.map((row) => [row.poiAssignmentId, row]))
	return dispatches.map((dispatch) => ({ ...dispatch, route: byDispatch.get(dispatch.id) ?? null }))
}

async function readPlaces(internal: InternalCaller, operationId: string) {
	const [pois, zones, tree, links] = await Promise.all([
		internal.poi.list({ operationId }),
		internal.zone.list({ operationId }),
		internal.layer.tree({ operationId }),
		internal.layerLink.list({ operationId }),
	])
	return { pois, zones, layers: { ...tree, links } }
}

// A route's meta with one more error code in its OpenAPI entry.
export function withError(meta: PublicApiMeta, code: number): PublicApiMeta {
	const errors = meta.openapi?.errorResponses
	if (!meta.openapi || !Array.isArray(errors)) return meta
	return { ...meta, openapi: { ...meta.openapi, errorResponses: [...errors, code] } }
}

// Unlike the other GET routes, it names one Operation that may not be the Application's.
const stateMeta = withError(
	route(
		'training:write',
		'/training-operations/{id}/state',
		'What the person does in the Operation, read in one call.',
		'training',
	),
	404,
)

export const trainingStateRoutes = {
	trainingOperationState: applicationProcedure
		.meta(stateMeta)
		.input(trainingOperationPathSchema)
		.output(trainingStateSchema)
		.query(async ({ ctx, input }) => {
			const internal = ctx.internal
			const operationId = input.id
			const { status } = await internal.training.requireOwn({ operationId })
			const [statuses, assets, dispatches, tours, alerts, messages, places] = await Promise.all([
				internal.assetStatus.list({ operationId }),
				readAssets(internal, operationId),
				readDispatches(internal, operationId),
				internal.tour.list({ operationId }),
				internal.alert.listForOperation({ operationId }),
				internal.training.messages({ operationId }),
				readPlaces(internal, operationId),
			])
			return asJson({
				operation: { id: operationId, status },
				statuses,
				assets,
				dispatches,
				tours,
				alerts,
				messages,
				...places,
			})
		}),
}
