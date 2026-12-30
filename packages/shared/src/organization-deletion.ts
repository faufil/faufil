// Deleting an Organization. What it owns (members, Modèles, settings) goes; the
// History it left in Operations shared with other Organizations stays there, under
// « Organisation supprimée », without a person's name.
//
// One function for `organization.delete` and the trial sweep, in one transaction:
//   - with no Moyen and no Message in a shared Operation, the row goes, cascades do the rest;
//   - otherwise the row stays, emptied (`deletedAt`), so its Moyens and Messages keep their
//     foreign key without removing the cascades one by one.
// An Operation is shared when another Organization participates in it or owns it.
import {
	type SQL,
	alerts,
	and,
	assetStatusTemplates,
	assetTypeTemplates,
	assets,
	assignments,
	authOrganizations,
	connectors,
	db,
	eq,
	inArray,
	isNull,
	logEntries,
	mapLayerTemplates,
	messages,
	ne,
	operationInvitations,
	operationJoinLinks,
	operationMembers,
	operationOrganizations,
	operations,
	or,
	organizationAuditLog,
	organizationInvitations,
	organizationTrackers,
	organizations,
	poiAssignments,
	poiTypeTemplates,
	positions,
	soloOutings,
	sql,
	teams,
	tourStops,
	trackers,
	zoneTypeTemplates,
} from '@faufil/db'
import { ORGANIZATION_DELETION_BLOCKED_BY_SAFETY, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { logInstanceAuditEvent } from './instance-audit'
import { type Transaction, findLiveOrganization } from './live-organization'
import { deleteOrganizationRow, removeOwnedOperations } from './operation-deletion'
import { emitAssetDeleted } from './realtime-events'
import { removeMessageAttachments } from './routers/message-attachment-removal'
import type { CallOrigin } from './trpc-context'

export const DELETED_ORGANIZATION_NAME = 'Organisation supprimée'
// A temporary Moyen is named after the person who crewed it.
export const ANONYMOUS_TEMPORARY_ASSET_NAME = 'Moyen temporaire'

export interface DeleteOrganizationInput {
	organizationId: string
	actorUserId: string
	origin?: CallOrigin
	// The Registre d'instance line: `organization.deleted` or `organization.trialDeleted`.
	audit: {
		action: 'organization.deleted' | 'organization.trialDeleted'
		description: string
		metadata?: Record<string, unknown>
	}
}

export type DeleteOrganizationOutcome = 'deleted' | 'emptied'

export async function deleteOrganization(
	input: DeleteOrganizationInput,
): Promise<DeleteOrganizationOutcome> {
	const archived: Array<{ id: string; operationId: string }> = []
	const outcome = await db.transaction(async (tx) => {
		const organization = await findLiveOrganization(input.organizationId, tx)
		if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })
		const { id } = organization
		await assertNoSafetyFollowUp(tx, id)

		const shared = await sharedOperationIds(tx, id)
		for (const operationId of shared) {
			archived.push(...(await anonymizeInOperation(tx, id, operationId)))
		}
		const keepsHistory = await hasHistoryIn(tx, id, shared)
		const result: DeleteOrganizationOutcome = keepsHistory ? 'emptied' : 'deleted'

		await removeOwnedOperations(tx, id, shared)
		if (organization.betterAuthOrganizationId) {
			// Members and invitations cascade from the Better Auth record.
			await tx
				.delete(authOrganizations)
				.where(eq(authOrganizations.id, organization.betterAuthOrganizationId))
		}
		if (keepsHistory) await emptyOrganization(tx, id, input.actorUserId)
		else await deleteOrganizationRow(tx, id)

		await logInstanceAuditEvent(
			{
				actorUserId: input.actorUserId,
				origin: input.origin,
				action: input.audit.action,
				targetType: 'organization',
				targetId: id,
				description: input.audit.description,
				metadata: { ...input.audit.metadata, outcome: result },
			},
			tx,
		)
		return result
	})
	for (const asset of archived) emitAssetDeleted(asset.operationId, asset.id)
	return outcome
}

// A safety follow-up in progress is not erased, wherever the Moyen is.
async function assertNoSafetyFollowUp(tx: Transaction, organizationId: string): Promise<void> {
	const ownAssets = tx
		.select({ id: assets.id })
		.from(assets)
		.where(eq(assets.organizationId, organizationId))
	const [openAlert] = await tx
		.select({ id: alerts.id })
		.from(alerts)
		.where(and(inArray(alerts.assetId, ownAssets), ne(alerts.state, 'closed')))
		.limit(1)
	const [activeOuting] = await tx
		.select({ id: soloOutings.id })
		.from(soloOutings)
		.where(and(inArray(soloOutings.assetId, ownAssets), isNull(soloOutings.endedAt)))
		.limit(1)
	if (openAlert || activeOuting) {
		throw new TRPCError({
			code: 'PRECONDITION_FAILED',
			message: ORGANIZATION_DELETION_BLOCKED_BY_SAFETY,
		})
	}
}

// The Operations this Organization is in (owner, participant, Moyen, Message or member),
// kept when another Organization owns one or participates in it.
async function sharedOperationIds(tx: Transaction, organizationId: string): Promise<string[]> {
	const involved = new Set<string>()
	const sources = await Promise.all([
		tx
			.select({ id: operations.id })
			.from(operations)
			.where(eq(operations.owningOrganizationId, organizationId)),
		tx
			.select({ id: operationOrganizations.operationId })
			.from(operationOrganizations)
			.where(eq(operationOrganizations.organizationId, organizationId)),
		tx
			.selectDistinct({ id: assets.operationId })
			.from(assets)
			.where(eq(assets.organizationId, organizationId)),
		tx
			.selectDistinct({ id: messages.operationId })
			.from(messages)
			.where(concernsOrganization(organizationId)),
		tx
			.selectDistinct({ id: operationMembers.operationId })
			.from(operationMembers)
			.where(eq(operationMembers.organizationId, organizationId)),
	])
	for (const rows of sources) for (const row of rows) involved.add(row.id)
	if (involved.size === 0) return []

	const ids = [...involved]
	const [owned, participating] = await Promise.all([
		tx
			.select({ id: operations.id })
			.from(operations)
			.where(and(inArray(operations.id, ids), ne(operations.owningOrganizationId, organizationId))),
		tx
			.selectDistinct({ id: operationOrganizations.operationId })
			.from(operationOrganizations)
			.where(
				and(
					inArray(operationOrganizations.operationId, ids),
					ne(operationOrganizations.organizationId, organizationId),
				),
			),
	])
	return [...new Set([...owned, ...participating].map((row) => row.id))]
}

// §3 of the issue, for one shared Operation. Returns the Moyens it archived, for the
// realtime event sent once the transaction has committed.
async function anonymizeInOperation(
	tx: Transaction,
	organizationId: string,
	operationId: string,
): Promise<Array<{ id: string; operationId: string }>> {
	const now = new Date()
	const ownAssets = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(and(eq(assets.operationId, operationId), eq(assets.organizationId, organizationId)))
	const assetIds = ownAssets.map((row) => row.id)
	// Only those who took part in this Operation on behalf of this Organization.
	const memberRows = await tx
		.select({ userId: operationMembers.userId })
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.organizationId, organizationId),
			),
		)
	const memberIds = memberRows.map((row) => row.userId)

	await endOngoingWork(tx, operationId, assetIds, memberIds, now)
	await stripPeople(tx, operationId, assetIds, memberIds)
	await stripMessages(tx, organizationId, operationId, memberIds, now)

	if (assetIds.length === 0) return []
	const archived = await tx
		.update(assets)
		.set({ archivedAt: now, updatedAt: now })
		.where(and(inArray(assets.id, assetIds), isNull(assets.archivedAt)))
		.returning({ id: assets.id, operationId: assets.operationId })
	await tx
		.update(assets)
		.set({ name: ANONYMOUS_TEMPORARY_ASSET_NAME })
		.where(and(inArray(assets.id, assetIds), eq(assets.temporary, true)))
	return archived
}

// Assignments and Dépêches in progress end; the Tournée is freed; a Tracker stops feeding
// an archived Moyen.
async function endOngoingWork(
	tx: Transaction,
	operationId: string,
	assetIds: string[],
	memberIds: string[],
	now: Date,
): Promise<void> {
	await tx
		.update(assignments)
		.set({ endedAt: now, updatedAt: now })
		.where(
			and(
				eq(assignments.operationId, operationId),
				isNull(assignments.endedAt),
				or(anyOf(assignments.assetId, assetIds), anyOf(assignments.userId, memberIds)),
			),
		)
	if (assetIds.length === 0) return
	await tx
		.update(poiAssignments)
		.set({ endedAt: now, updatedAt: now })
		.where(
			and(
				isNull(poiAssignments.endedAt),
				or(
					inArray(poiAssignments.assetId, assetIds),
					inArray(poiAssignments.targetAssetId, assetIds),
				),
			),
		)
	await tx.delete(tourStops).where(inArray(tourStops.assetId, assetIds))
	await tx
		.update(trackers)
		.set({ endedAt: now })
		.where(and(inArray(trackers.assetId, assetIds), isNull(trackers.endedAt)))
}

// `user_id` / `author_id` go on what concerns its Moyens or its members in this Operation.
async function stripPeople(
	tx: Transaction,
	operationId: string,
	assetIds: string[],
	memberIds: string[],
): Promise<void> {
	type Column = Parameters<typeof inArray>[0]
	const tracked = (assetColumn: Column, userColumn: Column) =>
		or(anyOf(assetColumn, assetIds), anyOf(userColumn, memberIds))

	await tx
		.update(positions)
		.set({ userId: null })
		.where(
			and(eq(positions.operationId, operationId), tracked(positions.assetId, positions.userId)),
		)
	await tx
		.update(assignments)
		.set({ userId: null })
		.where(
			and(
				eq(assignments.operationId, operationId),
				tracked(assignments.assetId, assignments.userId),
			),
		)
	await tx
		.update(alerts)
		.set({ userId: null })
		.where(and(eq(alerts.operationId, operationId), tracked(alerts.assetId, alerts.userId)))
	await stripSafetyActors(tx, operationId, memberIds)
	await tx
		.update(soloOutings)
		.set({ userId: null })
		.where(
			and(
				eq(soloOutings.operationId, operationId),
				tracked(soloOutings.assetId, soloOutings.userId),
			),
		)
	await tx
		.update(logEntries)
		.set({ authorId: null })
		.where(
			and(
				eq(logEntries.operationId, operationId),
				eq(logEntries.kind, 'system'),
				or(
					anyOf(logEntries.authorId, memberIds),
					and(eq(logEntries.targetType, 'asset'), anyOf(logEntries.targetId, assetIds)),
				),
			),
		)
	if (memberIds.length === 0) return
	await tx
		.update(logEntries)
		.set({ authorId: null, authorLabel: DELETED_ORGANIZATION_NAME })
		.where(
			and(
				eq(logEntries.operationId, operationId),
				eq(logEntries.kind, 'manual'),
				inArray(logEntries.authorId, memberIds),
			),
		)
}

// Who took charge of an Alerte or started a Sortie en solo is shown by name on the Field
// app: its members lose those ids too, whoever's Moyen it was.
async function stripSafetyActors(
	tx: Transaction,
	operationId: string,
	memberIds: string[],
): Promise<void> {
	if (memberIds.length === 0) return
	const inOperation = eq(alerts.operationId, operationId)
	await tx
		.update(alerts)
		.set({ acknowledgedBy: null })
		.where(and(inOperation, inArray(alerts.acknowledgedBy, memberIds)))
	await tx
		.update(alerts)
		.set({ closedBy: null })
		.where(and(inOperation, inArray(alerts.closedBy, memberIds)))
	const outingInOperation = eq(soloOutings.operationId, operationId)
	await tx
		.update(soloOutings)
		.set({ startedBy: null })
		.where(and(outingInOperation, inArray(soloOutings.startedBy, memberIds)))
	await tx
		.update(soloOutings)
		.set({ endedBy: null })
		.where(and(outingInOperation, inArray(soloOutings.endedBy, memberIds)))
}

// The text stays; the author and the files go.
async function stripMessages(
	tx: Transaction,
	organizationId: string,
	operationId: string,
	memberIds: string[],
	now: Date,
): Promise<void> {
	const ownMessages = await tx
		.update(messages)
		.set({ authorId: null })
		.where(
			and(
				eq(messages.operationId, operationId),
				or(eq(messages.authorOrganizationId, organizationId), anyOf(messages.authorId, memberIds)),
			),
		)
		.returning({ id: messages.id })
	await removeMessageAttachments(
		tx,
		ownMessages.map((row) => row.id),
		now,
	)
}

async function hasHistoryIn(
	tx: Transaction,
	organizationId: string,
	shared: string[],
): Promise<boolean> {
	if (shared.length === 0) return false
	const [asset] = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(and(eq(assets.organizationId, organizationId), inArray(assets.operationId, shared)))
		.limit(1)
	if (asset) return true
	const [message] = await tx
		.select({ id: messages.id })
		.from(messages)
		.where(and(inArray(messages.operationId, shared), concernsOrganization(organizationId)))
		.limit(1)
	return message !== undefined
}

// The row stays for the foreign keys of its Moyens and Messages; nothing else of it does.
// API keys belong to users (Agents too): ending the memberships, above, is all they need.
async function emptyOrganization(
	tx: Transaction,
	organizationId: string,
	actorUserId: string,
): Promise<void> {
	await tx.delete(assetTypeTemplates).where(eq(assetTypeTemplates.organizationId, organizationId))
	await tx
		.delete(assetStatusTemplates)
		.where(eq(assetStatusTemplates.organizationId, organizationId))
	await tx.delete(poiTypeTemplates).where(eq(poiTypeTemplates.organizationId, organizationId))
	await tx.delete(zoneTypeTemplates).where(eq(zoneTypeTemplates.organizationId, organizationId))
	await tx.delete(mapLayerTemplates).where(eq(mapLayerTemplates.organizationId, organizationId))
	await tx
		.delete(organizationInvitations)
		.where(eq(organizationInvitations.organizationId, organizationId))
	await tx
		.delete(organizationTrackers)
		.where(eq(organizationTrackers.organizationId, organizationId))
	await tx.delete(connectors).where(eq(connectors.organizationId, organizationId))
	await tx
		.delete(operationOrganizations)
		.where(eq(operationOrganizations.organizationId, organizationId))
	await tx.delete(operationMembers).where(eq(operationMembers.organizationId, organizationId))
	await tx
		.delete(operationInvitations)
		.where(eq(operationInvitations.organizationId, organizationId))
	await tx.delete(operationJoinLinks).where(eq(operationJoinLinks.organizationId, organizationId))
	await tx
		.update(operations)
		.set({ pendingOwnerOrganizationId: null })
		.where(eq(operations.pendingOwnerOrganizationId, organizationId))
	await tx
		.update(organizations)
		.set({
			name: DELETED_ORGANIZATION_NAME,
			// Frees the tag for a new Organization; unique because the id is.
			tag: `deleted-${organizationId}`,
			logoUrl: null,
			tier: 'FREE',
			appLockDelaySeconds: null,
			retentionWindowDays: null,
			deletedAt: new Date(),
			updatedAt: new Date(),
		})
		.where(eq(organizations.id, organizationId))
	// Its own register stays, closed by this line.
	await tx.insert(organizationAuditLog).values({
		id: generateId(),
		organizationId,
		actorUserId,
		action: 'ORGANIZATION_DELETED',
		description: 'Organisation supprimée, historique conservé dans les opérations partagées',
	})
}

// Matches nothing for an empty list. Never `undefined`: `and()` would drop it and the
// update would reach every row of the Operation.
function anyOf(column: Parameters<typeof inArray>[0], values: string[]): SQL {
	return values.length === 0 ? sql`false` : inArray(column, values)
}

// A Message counts as the Organization's when one of its members wrote it or it was sent to
// it or to one of its Équipes (`target_team_id` cascades: the row must stay for it).
function concernsOrganization(organizationId: string) {
	const ownTeams = db
		.select({ id: teams.id })
		.from(teams)
		.where(eq(teams.organizationId, organizationId))
	return or(
		eq(messages.authorOrganizationId, organizationId),
		eq(messages.targetOrganizationId, organizationId),
		inArray(messages.targetTeamId, ownTeams),
	)
}
