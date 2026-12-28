// The read side of the self-service Moyen change: who may use it,
// the caller's scope, and the list of available Moyens. Split out of
// asset-self-service-change.ts (which keeps the mutation) for the size ratchet.

import {
	and,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	db,
	eq,
	inArray,
	isNull,
	operationMembers,
	operations,
	users,
} from '@faufil/db'
import { type OperationRole, assetStatusCodeSchema, iconNameSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

// ACTEUR: Membre parity, same floor the removed entity's `create`
// enforced. Never Observateur (§2.3.4, read-only by definition).
export const SELF_SERVICE_ROLES: OperationRole[] = ['ADMIN', 'EDITOR', 'MEMBER', 'ACTEUR']

// The « Changement de moyen en libre-service » toggle, checked by both procedures.
export async function requireSelfServiceEnabled(operationId: string) {
	const [operation] = await db
		.select({ enabled: operations.selfServiceAssetChangeEnabled })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (!operation.enabled) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'Self-service asset change is disabled for this Operation',
		})
	}
}

// The exact refusal App Terrain reads as « VTT 2 n'est plus disponible. »
// (apps/field/src/lib/choose-asset.ts matches this text; keep both in step).
export const ASSET_NOT_AVAILABLE = 'Asset is not available'

export const availableAssetForChangeSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	assetTypeName: z.string(),
	// The sheet shows the Type's icon and who is already on board.
	assetTypeIcon: iconNameSchema,
	crewNames: z.array(z.string()),
	statusLabel: z.string().nullable(),
	statusColor: z.string(),
	statusCode: assetStatusCodeSchema.nullable(),
})

// The caller's scope, resolved server-side — shared by
// `listAvailableAssetsForChange` and `changeMine`, neither of which ever takes
// it as input (same shape as `asset.setMyStatus`). A caller with no
// active Assignment may choose a first Asset, so `currentAsset` is nullable.
// The Organization is the current Asset's when there is one (unchanged
// "Changer de moyen" rule), otherwise the caller's own Organization in the
// Operation (`operation_members.organization_id`); none means nothing to offer.
// Role floor is the caller's job (routers/assignment.ts).
export async function resolveCallerScope(
	executor: Pick<typeof db, 'select'>,
	operationId: string,
	userId: string,
) {
	const [member] = await executor
		.select({ organizationId: operationMembers.organizationId })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	if (!member) throw new TRPCError({ code: 'FORBIDDEN' })
	const [active] = await executor
		.select({ assetId: assignments.assetId })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	if (!active) return { currentAsset: null, organizationId: member.organizationId }
	const [currentAsset] = await executor.select().from(assets).where(eq(assets.id, active.assetId))
	if (!currentAsset) throw new TRPCError({ code: 'NOT_FOUND' })
	return { currentAsset, organizationId: currentAsset.organizationId }
}

// App Terrain's "Changer de moyen" sheet, replacing the removed Asset Change
// Request entity's own availability query. Same "disponible" rule the old
// entity's `create` validated: own Organization, not the current Asset, not
// reserved (`out_of_service`) or `unavailable`. Deliberately not
// `asset.list` (App PC's query, no Organization filter) — that would leak
// other Organizations' Assets to a field user, the same boundary
// `assignment.listMyOrganizationRoster` already draws.
export async function listAvailableAssetsForChange(operationId: string, userId: string) {
	const { currentAsset, organizationId } = await resolveCallerScope(db, operationId, userId)
	if (!organizationId) return []

	const rows = await db
		.select({
			id: assets.id,
			name: assets.name,
			assetTypeName: assetTypes.name,
			assetTypeIcon: assetTypes.icon,
			statusLabel: assetStatusDefinitions.label,
			statusColor: assetStatusDefinitions.color,
			statusCode: assetStatusDefinitions.code,
			isReserved: assetStatusDefinitions.isReserved,
		})
		.from(assets)
		.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(
			and(
				eq(assets.operationId, operationId),
				eq(assets.organizationId, organizationId),
				isNull(assets.archivedAt),
			),
		)
	const available = rows.filter(
		(row) => row.id !== currentAsset?.id && !row.isReserved && row.statusCode !== 'unavailable',
	)
	const crewNamesByAsset = await activeCrewNames(
		operationId,
		available.map((row) => row.id),
	)
	return available.map(({ isReserved: _isReserved, ...row }) => ({
		...row,
		crewNames: crewNamesByAsset.get(row.id) ?? [],
	}))
}

// Names of the people currently on each Asset, oldest Assignment
// first. Every Asset here is already in the caller's own Organization, so no
// name from another Organization can reach the list.
async function activeCrewNames(operationId: string, assetIds: string[]) {
	const byAsset = new Map<string, string[]>()
	if (assetIds.length === 0) return byAsset
	const rows = await db
		.select({ assetId: assignments.assetId, name: users.name })
		.from(assignments)
		.innerJoin(users, eq(users.id, assignments.userId))
		.where(
			and(
				eq(assignments.operationId, operationId),
				inArray(assignments.assetId, assetIds),
				isNull(assignments.endedAt),
			),
		)
		.orderBy(assignments.startedAt)
	for (const row of rows) byAsset.set(row.assetId, [...(byAsset.get(row.assetId) ?? []), row.name])
	return byAsset
}
