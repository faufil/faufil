// App Terrain's « Sur le terrain »: the Moyens of the caller's own Organization with no
// current Affectation, which the roster (one row per crew member) cannot list. Such a
// Moyen shows « Sans utilisateur ». Kept apart from `listMyOrganizationRoster` because
// installed apps expect a person on every roster row.
// Same access as the roster: an active Affectation in this Operation, own Organization only.
import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	exists,
	isNull,
	not,
	teams,
} from '@faufil/db'
import { assetStatusCodeSchema, iconNameSchema } from '@faufil/domain'
import { z } from 'zod'

import { protectedProcedure } from '../trpc'
import { callerRosterScope } from './assignment-roster'

const uncrewedAssetSchema = z.object({
	assetId: z.string().uuid(),
	assetName: z.string(),
	assetTypeName: z.string(),
	assetTypeIcon: iconNameSchema,
	teamName: z.string().nullable(),
	// Same meaning as on the roster: null = not customized, resolved per locale by code.
	statusLabel: z.string().nullable(),
	statusColor: z.string(),
	statusCode: assetStatusCodeSchema.nullable(),
	hasPosition: z.boolean(),
})

export const listMyOrganizationUncrewedAssetsProcedure = protectedProcedure
	.input(z.object({ operationId: z.string().uuid() }))
	.output(z.array(uncrewedAssetSchema))
	.query(async ({ ctx, input }) => {
		const own = await callerRosterScope(input.operationId, ctx.session.user.id)
		if (!own) return []
		const crewed = db
			.select({ id: assignments.id })
			.from(assignments)
			.where(and(eq(assignments.assetId, assets.id), isNull(assignments.endedAt)))
		const rows = await db
			.select({
				assetId: assets.id,
				assetName: assets.name,
				assetTypeName: assetTypes.name,
				assetTypeIcon: assetTypes.icon,
				teamName: teams.name,
				statusLabel: assetStatusDefinitions.label,
				statusColor: assetStatusDefinitions.color,
				statusCode: assetStatusDefinitions.code,
				// One `asset_positions` row per Asset: this left join never fans out.
				positionAssetId: assetPositions.assetId,
			})
			.from(assets)
			.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
			.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
			.leftJoin(teams, eq(teams.id, assets.teamId))
			.leftJoin(assetPositions, eq(assetPositions.assetId, assets.id))
			.where(
				and(
					eq(assets.operationId, input.operationId),
					eq(assets.organizationId, own.organizationId),
					// An archived Moyen is gone from the Operation's lists.
					isNull(assets.archivedAt),
					not(exists(crewed)),
				),
			)
		return rows.map(({ positionAssetId, ...row }) => ({
			...row,
			hasPosition: positionAssetId !== null,
		}))
	})
