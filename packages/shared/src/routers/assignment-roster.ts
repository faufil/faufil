// App Terrain's "Équipe" tab: every active assignment within the caller's OWN organization
// for this Operation. `assignment.listActive` deliberately doesn't filter by organization
// (App PC's Équipes panel shows every participating Organization to Operation staff);
// reusing it here would leak other Organizations' Assets to a field user before the real
// inter-organization visibility setting (§3.1, V2) exists.
// Authorization: logged in + holding an active assignment in this Operation (reading your
// own Organization's roster), no requireOperationEditScope: read-only.
//
// The one procedure that gives a teammate's phone number. Only when
// she shares it, the Operation has « SMS entre équipiers » on, and it is not closed. The
// scope stays the same: active Affectations of the caller's own Organization. Only a
// person's own session reads it: never an Agent, the MCP server or an Application (`/v1`).
import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	isNull,
	operations,
	teams,
	userPhoneNumbers,
	users,
} from '@faufil/db'
import {
	assetStatusCodeSchema,
	assignmentSchema,
	iconNameSchema,
	visibleTeammatePhoneNumber,
} from '@faufil/domain'
import { z } from 'zod'

import { withUserImage } from '../profile-image'
import { protectedProcedure } from '../trpc'

const rosterRowSchema = assignmentSchema.extend({
	userName: z.string(),
	userImage: z.string().nullable(),
	userEmail: z.string(),
	assetName: z.string(),
	assetTypeName: z.string(),
	assetTypeIcon: iconNameSchema, // Each « Sur le terrain » row
	teamName: z.string().nullable(),
	// Nullable override: null = "not customized" (App Terrain resolves
	// `assets.statusDefaults.<statusCode>` per locale), non-null = verbatim and
	// authoritative over the `code` translation.
	statusLabel: z.string().nullable(),
	statusColor: z.string(),
	statusCode: assetStatusCodeSchema.nullable(),
	// Whether this Asset has a current computed position (`asset_positions` row).
	// Drives the roster's "Localiser" button: disabled when false, since there is nowhere
	// on the map to fly to.
	hasPosition: z.boolean(),
	// E.164, null unless shared and allowed (see above).
	phoneNumber: z.string().nullable(),
})

/** The caller's Organization in this Operation, and what decides whether numbers show. */
export async function callerRosterScope(operationId: string, userId: string) {
	const [own] = await db
		.select({
			organizationId: assets.organizationId,
			teammatesEnabled: operations.teammateSmsEnabled,
			operationStatus: operations.status,
		})
		.from(assignments)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.innerJoin(operations, eq(operations.id, assignments.operationId))
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	return own
}

export const listMyOrganizationRosterProcedure = protectedProcedure
	.input(z.object({ operationId: z.string().uuid() }))
	.output(z.array(rosterRowSchema))
	.query(async ({ ctx, input }) => {
		const own = await callerRosterScope(input.operationId, ctx.session.user.id)
		if (!own) return []
		const byPerson = !ctx.agent && !ctx.application && ctx.origin !== 'mcp'

		const rows = await db
			.select({
				id: assignments.id,
				operationId: assignments.operationId,
				userId: users.id,
				assetId: assignments.assetId,
				startedAt: assignments.startedAt,
				endedAt: assignments.endedAt,
				createdAt: assignments.createdAt,
				updatedAt: assignments.updatedAt,
				userName: users.name,
				userImage: users.image,
				userEmail: users.email,
				assetName: assets.name,
				assetTypeName: assetTypes.name,
				assetTypeIcon: assetTypes.icon,
				teamName: teams.name,
				statusLabel: assetStatusDefinitions.label,
				statusColor: assetStatusDefinitions.color,
				statusCode: assetStatusDefinitions.code,
				// non-null only when this Asset has a current computed position; one
				// `asset_positions` row per Asset, so this left join never fans out the rows.
				positionAssetId: assetPositions.assetId,
				phoneNumber: userPhoneNumbers.phoneNumber,
				phoneNumberShared: userPhoneNumbers.shared,
			})
			.from(assignments)
			.innerJoin(users, eq(users.id, assignments.userId))
			.innerJoin(assets, eq(assets.id, assignments.assetId))
			.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
			.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
			.leftJoin(teams, eq(teams.id, assets.teamId))
			.leftJoin(assetPositions, eq(assetPositions.assetId, assignments.assetId))
			// One row per User at most: `user_id` is the primary key.
			.leftJoin(userPhoneNumbers, eq(userPhoneNumbers.userId, users.id))
			.where(
				and(
					eq(assignments.operationId, input.operationId),
					eq(assets.organizationId, own.organizationId),
					isNull(assignments.endedAt),
				),
			)
		// The public-link visitor holds no Assignment: it never reaches here.
		return rows.map(({ positionAssetId, phoneNumber, phoneNumberShared, ...row }) => ({
			...withUserImage(row),
			hasPosition: positionAssetId !== null,
			phoneNumber: visibleTeammatePhoneNumber({
				phoneNumber,
				shared: phoneNumberShared,
				teammatesEnabled: own.teammatesEnabled && byPerson,
				operationClosed: own.operationStatus === 'CLOSED',
			}),
		}))
	})
