import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	isNotNull,
	isNull,
	poiAssignments,
} from '@faufil/db'
import { iconNameSchema, poiAssignmentSchema } from '@faufil/domain'
import { z } from 'zod'

import { protectedProcedure } from '../trpc'

export const myCurrentTargetAssetSchema = poiAssignmentSchema
	.extend({
		targetAssetId: z.string().uuid(),
		targetAssetName: z.string(),
		targetAssetTypeName: z.string(),
		// Same pair as a Moyen marker: the Type's icon, the Status's color.
		icon: iconNameSchema,
		color: z.string(),
		// Its last known position, null when it never sent one.
		lat: z.number().nullable(),
		lon: z.number().nullable(),
		lastCapturedAt: z.date().nullable(),
	})
	.nullable()

// The caller's own active dispatch when its destination is another Moyen,
// which `myCurrent` leaves out: installed apps read `myCurrent` as a POI, so it keeps its
// shape. Gives the Moyen to join and where it was last seen, whatever its Organization:
// the coordination sent this crew to it, so its position is what the crew needs to get there.
// The route comes from `listRoutes`, recomputed server-side as the target moves.
export const myCurrentTargetAssetProcedure = protectedProcedure
	.input(z.object({ operationId: z.string().uuid() }))
	.output(myCurrentTargetAssetSchema)
	.query(async ({ ctx, input }) => {
		const [own] = await db
			.select({ assetId: assignments.assetId })
			.from(assignments)
			.where(
				and(
					eq(assignments.operationId, input.operationId),
					eq(assignments.userId, ctx.session.user.id),
					isNull(assignments.endedAt),
				),
			)
		if (!own) return null

		const [row] = await db
			.select({
				dispatch: poiAssignments,
				targetAssetName: assets.name,
				targetAssetTypeName: assetTypes.name,
				icon: assetTypes.icon,
				color: assetStatusDefinitions.color,
				lat: assetPositions.lat,
				lon: assetPositions.lon,
				lastCapturedAt: assetPositions.lastCapturedAt,
			})
			.from(poiAssignments)
			.innerJoin(assets, eq(assets.id, poiAssignments.targetAssetId))
			.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
			.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
			.leftJoin(assetPositions, eq(assetPositions.assetId, poiAssignments.targetAssetId))
			.where(
				and(
					eq(poiAssignments.assetId, own.assetId),
					isNull(poiAssignments.endedAt),
					isNotNull(poiAssignments.targetAssetId),
				),
			)
		if (!row) return null
		const { dispatch, ...target } = row
		const { targetAssetId } = dispatch
		if (targetAssetId === null) return null
		return { ...dispatch, ...target, targetAssetId }
	})
