import {
	and,
	assetPositionHistory,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	type db,
	eq,
	isNull,
	or,
	poiAssignments,
	positions,
	teams,
	users,
} from '@faufil/db'
import { type TemporaryAssetCleanup, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { deleteAsset } from './operation-deletion'
import { carriesLiveDevice } from './organization-tracker-registry'
import { endActiveAssignment, lockPersonAssignment } from './subject-locks'

// Both helpers below run in the caller's transaction: Moyen and Assignment commit together.
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export interface CreateTemporaryAssetForUserArgs {
	operationId: string
	// The owning Organization of the new Asset — required (`assets.organizationId`
	// is not-null). Callers that only have a role link with no Organization
	// (an OBSERVER Operation Join Link) must not create a temporary Moyen at all.
	organizationId: string
	userId: string
	// A Team the new Asset joins, or `null` for "sans équipe".
	teamId: string | null
	// « Créer mon moyen » names the Moyen and picks its Type. Defaults: the
	// User's name, the Operation's pedestrian Type.
	name?: string
	assetTypeId?: string
}

export interface TemporaryAssetCreation {
	assignment: typeof assignments.$inferSelect
	asset: typeof assets.$inferSelect
	teamName: string | null
}

// When the Organization has a single Team in this Operation, a new temporary
// Moyen joins it; with none or several, it stays "sans équipe".
export async function soleOrganizationTeamId(
	tx: DbTransaction,
	operationId: string,
	organizationId: string,
): Promise<string | null> {
	const rows = await tx
		.select({ id: teams.id })
		.from(teams)
		.where(and(eq(teams.operationId, operationId), eq(teams.organizationId, organizationId)))
	return rows.length === 1 ? (rows[0]?.id ?? null) : null
}

// The one temporary-Moyen creation, shared by drag & drop, the join flow
// and « Créer mon moyen ». Ends any active assignment the User has in
// this Operation, creates a `temporary` Asset and assigns them to it. The caller
// emits `asset.created` / `assignment.changed` *after* the transaction commits.
export async function createTemporaryAssetForUserTx(
	tx: DbTransaction,
	args: CreateTemporaryAssetForUserArgs,
): Promise<TemporaryAssetCreation> {
	const { operationId, organizationId, userId, teamId } = args
	// The join flow and drag & drop lock the person too (re-entrant for
	// « Créer mon moyen », which already holds it).
	await lockPersonAssignment(tx, operationId, userId)
	// A provided Team must belong to this Operation, never a cross-Operation `teamId`.
	let teamName: string | null = null
	if (teamId !== null) {
		const [team] = await tx.select().from(teams).where(eq(teams.id, teamId))
		if (!team) throw new TRPCError({ code: 'NOT_FOUND' })
		if (team.operationId !== operationId) throw new TRPCError({ code: 'BAD_REQUEST' })
		teamName = team.name
	}

	// The pedestrian Type is found by `profile`, not a renameable name (§102). A given
	// Type must belong to this Operation.
	const [assetType] = await tx
		.select()
		.from(assetTypes)
		.where(
			and(
				eq(assetTypes.operationId, operationId),
				args.assetTypeId
					? eq(assetTypes.id, args.assetTypeId)
					: eq(assetTypes.profile, 'pedestrian'),
			),
		)
	if (!assetType) throw new TRPCError({ code: 'BAD_REQUEST' })
	const [defaultStatus] = await tx
		.select()
		.from(assetStatusDefinitions)
		.where(eq(assetStatusDefinitions.operationId, operationId))
	if (!defaultStatus) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
	const [user] = await tx.select().from(users).where(eq(users.id, userId))
	if (!user) throw new TRPCError({ code: 'NOT_FOUND' })
	const assetId = generateId()
	await tx.insert(assets).values({
		id: assetId,
		name: args.name ?? user.name,
		assetTypeId: assetType.id,
		organizationId,
		operationId,
		teamId,
		statusId: defaultStatus.id,
		temporary: true,
	})

	await endActiveAssignment(tx, operationId, userId)

	const assignmentId = generateId()
	await tx.insert(assignments).values({ id: assignmentId, operationId, userId, assetId })

	const [assignment] = await tx.select().from(assignments).where(eq(assignments.id, assignmentId))
	if (!assignment) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
	const [asset] = await tx.select().from(assets).where(eq(assets.id, assetId))
	if (!asset) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })

	return { assignment, asset, teamName }
}

// After a User's Assignment on `vacatedAssetId` ended: a crewless `temporary` Moyen
// is deleted without History, else archiving is *suggested*. Null when nothing applies;
// never emits/logs (the caller does, after commit). One carrying a device stays.
export async function cleanupOrphanedTemporaryAsset(
	tx: DbTransaction,
	vacatedAssetId: string,
): Promise<TemporaryAssetCleanup | null> {
	const [asset] = await tx.select().from(assets).where(eq(assets.id, vacatedAssetId))
	if (!asset || !asset.temporary || asset.archivedAt) return null

	const [stillCrewed] = await tx
		.select({ id: assignments.id })
		.from(assignments)
		.where(and(eq(assignments.assetId, vacatedAssetId), isNull(assignments.endedAt)))
		.limit(1)
	if (stillCrewed) return null // still crewed by someone else
	if (await carriesLiveDevice(tx, vacatedAssetId)) return null

	if (await temporaryAssetHasHistory(tx, vacatedAssetId)) {
		return { action: 'archive-suggested', assetId: asset.id, assetName: asset.name }
	}

	await deleteAsset(tx, vacatedAssetId)
	return { action: 'deleted', assetId: asset.id, assetName: asset.name }
}

// History = data a cascade delete would destroy: a position (raw, computed or
// historical), a POI dispatch, or more than the single onboarding Assignment.
async function temporaryAssetHasHistory(tx: DbTransaction, assetId: string): Promise<boolean> {
	const [pos] = await tx
		.select({ id: positions.id })
		.from(positions)
		.where(eq(positions.assetId, assetId))
		.limit(1)
	if (pos) return true
	const [computed] = await tx
		.select({ id: assetPositions.assetId })
		.from(assetPositions)
		.where(eq(assetPositions.assetId, assetId))
		.limit(1)
	if (computed) return true
	const [historical] = await tx
		.select({ id: assetPositionHistory.id })
		.from(assetPositionHistory)
		.where(eq(assetPositionHistory.assetId, assetId))
		.limit(1)
	if (historical) return true
	const [poi] = await tx
		.select({ id: poiAssignments.id })
		.from(poiAssignments)
		.where(or(eq(poiAssignments.assetId, assetId), eq(poiAssignments.targetAssetId, assetId)))
		.limit(1)
	if (poi) return true
	// More than one Assignment ever means crew came and went: History too.
	const rows = await tx
		.select({ id: assignments.id })
		.from(assignments)
		.where(eq(assignments.assetId, assetId))
	return rows.length > 1
}
