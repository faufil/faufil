// The `/v1` routes. Each one calls the internal procedures in-process,
// as the person (see trpc.ts), so their role checks all apply: no other path to the data.
// Every object is wrapped in a named field, so a list can gain fields beside it later.
import { z } from 'zod/v4'

import { layerImportRoutes } from './layer-imports'
import { layerWriteRoutes } from './layer-write-routes'
import { asJson, route } from './route'
import {
	historyInputSchema,
	historySchema,
	layersSchema,
	meSchema,
	operationIdInputSchema,
	operationSchema,
	poisSchema,
	positionSchema,
	zonesSchema,
} from './schemas'
import { trainingRoutes } from './training-routes'
import { applicationProcedure, publicApiRouter } from './trpc'

export const publicRouter = publicApiRouter({
	me: applicationProcedure
		.meta(route(null, '/me', "The token's person and permissions.", 'account'))
		.input(z.object({}))
		.output(meSchema)
		.query(({ ctx }) => {
			const { user } = ctx.application.internal.session
			return {
				user: { id: user.id, name: user.name, email: user.email },
				applicationId: ctx.application.clientId,
				permissions: ctx.application.permissions,
			}
		}),

	operations: applicationProcedure
		.meta(
			route(
				'operations:read',
				'/operations',
				'The Operations the person belongs to.',
				'operations',
			),
		)
		.input(z.object({}))
		.output(z.object({ operations: z.array(operationSchema) }))
		.query(async ({ ctx }) => {
			const memberships = await ctx.internal.operationMember.listMine()
			const operations = memberships.map(({ role, operation }) => ({ ...operation, role }))
			return asJson({ operations })
		}),

	layers: applicationProcedure
		.meta(
			route(
				'layers:read',
				'/operations/{id}/layers',
				'Layers, their objects and sources.',
				'layers',
			),
		)
		.input(operationIdInputSchema)
		.output(layersSchema)
		.query(async ({ ctx, input }) => {
			const operationId = input.id
			const [tree, links] = await Promise.all([
				ctx.internal.layer.tree({ operationId }),
				ctx.internal.layerLink.list({ operationId }),
			])
			return asJson({ ...tree, links })
		}),

	positions: applicationProcedure
		.meta(
			route(
				'positions:read',
				'/operations/{id}/positions',
				'The last position of each Asset.',
				'positions',
			),
		)
		.input(operationIdInputSchema)
		.output(z.object({ positions: z.array(positionSchema) }))
		.query(async ({ ctx, input }) => {
			const positions = await ctx.internal.position.listCurrent({ operationId: input.id })
			return asJson({ positions })
		}),

	positionHistory: applicationProcedure
		.meta(
			route(
				'positions:read',
				'/operations/{id}/positions/history',
				"One Asset's trail over a window.",
				'positions',
			),
		)
		.input(historyInputSchema)
		.output(historySchema)
		.query(async ({ ctx, input }) => {
			const history = await ctx.internal.position.listHistory({
				operationId: input.id,
				assetId: input.assetId,
				since: new Date(input.since),
				until: input.until ? new Date(input.until) : undefined,
			})
			return asJson(history)
		}),

	pois: applicationProcedure
		.meta(route('places:read', '/operations/{id}/pois', 'POIs and their types.', 'places'))
		.input(operationIdInputSchema)
		.output(poisSchema)
		.query(async ({ ctx, input }) => {
			const operationId = input.id
			const [pois, types] = await Promise.all([
				ctx.internal.poi.list({ operationId }),
				ctx.internal.poiType.list({ operationId }),
			])
			return asJson({ pois, types })
		}),

	zones: applicationProcedure
		.meta(route('places:read', '/operations/{id}/zones', 'Zones and their types.', 'places'))
		.input(operationIdInputSchema)
		.output(zonesSchema)
		.query(async ({ ctx, input }) => {
			const operationId = input.id
			const [zones, types] = await Promise.all([
				ctx.internal.zone.list({ operationId }),
				ctx.internal.zoneType.list({ operationId }),
			])
			return asJson({ zones, types })
		}),

	...layerWriteRoutes,
	...layerImportRoutes,
	...trainingRoutes,
})

export type PublicRouter = typeof publicRouter
