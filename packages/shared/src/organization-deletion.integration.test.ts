import {
	alerts,
	and,
	assets,
	assignments,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	logEntries,
	messages,
	operationMembers,
	operationOrganizations,
	operations,
	organizationAuditLog,
	organizations,
	pool,
	positions,
	soloOutings,
	teams,
} from '@faufil/db'
import { ORGANIZATION_DELETION_BLOCKED_BY_SAFETY } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { ANONYMOUS_TEMPORARY_ASSET_NAME, DELETED_ORGANIZATION_NAME } from './organization-deletion'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'
import { sweepExpiredTrialOrganizations } from './trial-organization-retention'

afterAll(async () => {
	await pool.end()
})

type Ctx = Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx']

async function activeStatusId(ctx: Ctx, operationId: string): Promise<string> {
	const statuses = await createCaller(ctx).assetStatus.list({ operationId })
	const active = statuses.find((status) => status.code === 'active')
	if (!active) throw new Error('active status not seeded')
	return active.id
}

async function createAsset(
	ctx: Ctx,
	operationId: string,
	organizationId: string,
	name: string,
	temporary = false,
) {
	const id = crypto.randomUUID()
	await db.insert(assets).values({
		id,
		name,
		temporary,
		organizationId,
		operationId,
		assetTypeId: await defaultAssetTypeId(ctx, operationId),
		statusId: await activeStatusId(ctx, operationId),
	})
	return id
}

// One person crewing one Moyen in the Operation on behalf of `organizationId`, with a
// position, a Message, a `manual` and a `system` Journal entry.
async function crewMember(input: {
	operationId: string
	organizationId: string
	assetId: string
	name: string
}) {
	const { userId } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: input.operationId,
		userId,
		organizationId: input.organizationId,
		role: 'MEMBER',
	})
	await db.insert(assignments).values({
		id: crypto.randomUUID(),
		operationId: input.operationId,
		userId,
		assetId: input.assetId,
	})
	await db.insert(positions).values({
		id: crypto.randomUUID(),
		operationId: input.operationId,
		userId,
		assetId: input.assetId,
		lat: 45,
		lon: 5,
		accuracy: 5,
		capturedAt: new Date(),
	})
	await db.insert(messages).values({
		id: crypto.randomUUID(),
		operationId: input.operationId,
		targetType: 'operation',
		authorId: userId,
		authorOrganizationId: input.organizationId,
		text: 'Arrivés au poste',
	})
	await db.insert(logEntries).values([
		{
			id: crypto.randomUUID(),
			operationId: input.operationId,
			authorId: userId,
			authorLabel: input.name,
			kind: 'manual',
			content: 'Ronde terminée',
			visibility: 'OPERATION',
		},
		{
			id: crypto.randomUUID(),
			operationId: input.operationId,
			authorId: userId,
			kind: 'system',
			content: 'Statut changé',
			visibility: 'OPERATION',
		},
	])
	return userId
}

// A host Organization owns an Operation where a guest Organization takes part. A person
// belongs to both and takes part on behalf of the host.
async function sharedOperationFixture() {
	const { ctx: hostCtx } = await signUpAndAuthenticate()
	const host = await createOrganizationAs(hostCtx)
	const { userId: guestAdminId, ctx: guestCtx } = await signUpAndAuthenticate()
	const guest = await createOrganizationAs(guestCtx)
	const operation = await createCaller(hostCtx).operation.create({
		name: 'Partagée',
		owningOrganizationId: host.id,
		type: 'REAL',
	})
	await db.insert(operationOrganizations).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		organizationId: guest.id,
	})
	const guestAssetId = await createAsset(hostCtx, operation.id, guest.id, 'VSAV invité')
	const temporaryAssetId = await createAsset(hostCtx, operation.id, guest.id, 'Jean Dupont', true)
	const hostAssetId = await createAsset(hostCtx, operation.id, host.id, 'VSAV hôte')

	const guestMemberId = await crewMember({
		operationId: operation.id,
		organizationId: guest.id,
		assetId: temporaryAssetId,
		name: 'Jean Dupont',
	})
	const dualMemberId = await crewMember({
		operationId: operation.id,
		organizationId: host.id,
		assetId: hostAssetId,
		name: 'Marie Durand',
	})
	await addOrganizationMember(guest.betterAuthOrganizationId, dualMemberId, 'MEMBER')

	// An Operation only the guest takes part in.
	const ownOperation = await createCaller(guestCtx).operation.create({
		name: 'Interne',
		owningOrganizationId: guest.id,
		type: 'REAL',
	})
	return {
		host,
		guest,
		guestCtx,
		guestAdminId,
		operation,
		ownOperation,
		guestAssetId,
		temporaryAssetId,
		hostAssetId,
		guestMemberId,
		dualMemberId,
	}
}

async function rowsOf(operationId: string, userId: string) {
	const [position] = await db
		.select()
		.from(positions)
		.where(and(eq(positions.operationId, operationId), eq(positions.userId, userId)))
	const [assignment] = await db
		.select()
		.from(assignments)
		.where(and(eq(assignments.operationId, operationId), eq(assignments.userId, userId)))
	const [message] = await db
		.select()
		.from(messages)
		.where(and(eq(messages.operationId, operationId), eq(messages.authorId, userId)))
	const journal = await db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.authorId, userId)))
	return { position, assignment, message, journal }
}

async function organizationRow(id: string) {
	const [row] = await db.select().from(organizations).where(eq(organizations.id, id))
	return row
}

describe('organization.delete with History in a shared Operation', () => {
	it('keeps the History under « Organisation supprimée », without its people', async () => {
		const f = await sharedOperationFixture()
		await createCaller(f.guestCtx).organization.delete({ id: f.guest.id })

		const row = await organizationRow(f.guest.id)
		expect(row).toMatchObject({
			name: DELETED_ORGANIZATION_NAME,
			betterAuthOrganizationId: null,
			logoUrl: null,
			tier: 'FREE',
		})
		expect(row?.deletedAt).not.toBeNull()

		// Moyens archived, still under the emptied Organization.
		const guestAssets = await db.select().from(assets).where(eq(assets.organizationId, f.guest.id))
		expect(guestAssets).toHaveLength(2)
		for (const asset of guestAssets) expect(asset.archivedAt).not.toBeNull()
		const temporary = guestAssets.find((asset) => asset.id === f.temporaryAssetId)
		expect(temporary?.name).toBe(ANONYMOUS_TEMPORARY_ASSET_NAME)
		expect(guestAssets.find((asset) => asset.id === f.guestAssetId)?.name).toBe('VSAV invité')

		// Positions, assignments, Messages and Journal still there, nobody's name on them.
		const [position] = await db
			.select()
			.from(positions)
			.where(eq(positions.assetId, f.temporaryAssetId))
		expect(position?.userId).toBeNull()
		const [assignment] = await db
			.select()
			.from(assignments)
			.where(eq(assignments.assetId, f.temporaryAssetId))
		expect(assignment?.userId).toBeNull()
		expect(assignment?.endedAt).not.toBeNull()
		const guestMessages = await db
			.select()
			.from(messages)
			.where(eq(messages.authorOrganizationId, f.guest.id))
		expect(guestMessages).toHaveLength(1)
		expect(guestMessages[0]?.authorId).toBeNull()
		expect(guestMessages[0]?.text).toBe('Arrivés au poste')
		const guestRows = await rowsOf(f.operation.id, f.guestMemberId)
		expect(guestRows.journal).toHaveLength(0)
		const narratives = await db
			.select()
			.from(logEntries)
			.where(
				and(eq(logEntries.operationId, f.operation.id), eq(logEntries.content, 'Ronde terminée')),
			)
		expect(narratives.map((entry) => entry.authorLabel).sort()).toEqual([
			'Marie Durand',
			DELETED_ORGANIZATION_NAME,
		])

		// Someone who came on behalf of the host keeps everything.
		const dual = await rowsOf(f.operation.id, f.dualMemberId)
		expect(dual.position).toBeDefined()
		expect(dual.assignment?.endedAt).toBeNull()
		expect(dual.message).toBeDefined()
		expect(dual.journal).toHaveLength(2)

		// Participation gone; its own Operation gone; the shared one stays with its owner.
		const participations = await db
			.select()
			.from(operationOrganizations)
			.where(eq(operationOrganizations.organizationId, f.guest.id))
		expect(participations).toHaveLength(0)
		const ownOperation = await db
			.select()
			.from(operations)
			.where(eq(operations.id, f.ownOperation.id))
		expect(ownOperation).toHaveLength(0)
		const [shared] = await db.select().from(operations).where(eq(operations.id, f.operation.id))
		expect(shared?.owningOrganizationId).toBe(f.host.id)

		// Both registers note it.
		const [lastLine] = await db
			.select()
			.from(organizationAuditLog)
			.where(
				and(
					eq(organizationAuditLog.organizationId, f.guest.id),
					eq(organizationAuditLog.action, 'ORGANIZATION_DELETED'),
				),
			)
		expect(lastLine?.actorUserId).toBe(f.guestAdminId)
		const [registre] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'organization.deleted'),
					eq(instanceAuditLog.targetId, f.guest.id),
				),
			)
		expect(registre?.metadata).toMatchObject({ outcome: 'emptied' })
	})

	it('keeps a Message sent to one of its Équipes when it has no Moyen there', async () => {
		const { ctx: hostCtx, userId: hostAdminId } = await signUpAndAuthenticate()
		const host = await createOrganizationAs(hostCtx)
		const { ctx: guestCtx } = await signUpAndAuthenticate()
		const guest = await createOrganizationAs(guestCtx)
		const operation = await createCaller(hostCtx).operation.create({
			name: 'Partagée',
			owningOrganizationId: host.id,
			type: 'REAL',
		})
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: guest.id,
		})
		const teamId = crypto.randomUUID()
		await db
			.insert(teams)
			.values({ id: teamId, name: 'Équipe B', operationId: operation.id, organizationId: guest.id })
		const messageId = crypto.randomUUID()
		await db.insert(messages).values({
			id: messageId,
			operationId: operation.id,
			targetType: 'team',
			targetTeamId: teamId,
			authorId: hostAdminId,
			authorOrganizationId: host.id,
			text: 'Rejoignez le poste 2',
		})

		await createCaller(guestCtx).organization.delete({ id: guest.id })

		expect((await organizationRow(guest.id))?.deletedAt).not.toBeNull()
		const [message] = await db.select().from(messages).where(eq(messages.id, messageId))
		expect(message).toMatchObject({ authorId: hostAdminId, text: 'Rejoignez le poste 2' })
	})

	it('removes its members from the Alertes and Sorties en solo they handled on other Moyens', async () => {
		const f = await sharedOperationFixture()
		const now = new Date()
		const handledByGuest = crypto.randomUUID()
		const handledByHost = crypto.randomUUID()
		await db.insert(alerts).values([
			{
				id: handledByGuest,
				operationId: f.operation.id,
				assetId: f.hostAssetId,
				cause: 'sos',
				state: 'closed',
				acknowledgedAt: now,
				acknowledgedBy: f.guestMemberId,
				closedAt: now,
				closedBy: f.guestMemberId,
			},
			{
				id: handledByHost,
				operationId: f.operation.id,
				assetId: f.hostAssetId,
				cause: 'sos',
				state: 'closed',
				acknowledgedAt: now,
				acknowledgedBy: f.dualMemberId,
				closedAt: now,
				closedBy: f.dualMemberId,
			},
		])
		const outingId = crypto.randomUUID()
		await db.insert(soloOutings).values({
			id: outingId,
			operationId: f.operation.id,
			assetId: f.hostAssetId,
			userId: f.dualMemberId,
			startedBy: f.guestMemberId,
			endedBy: f.guestMemberId,
			endedAt: now,
			plannedEndAt: now,
			checkInIntervalMinutes: 60,
			graceMinutes: 5,
			signalLostMinutes: 30,
			nextCheckInDueAt: now,
		})

		await createCaller(f.guestCtx).organization.delete({ id: f.guest.id })

		const [guestAlert] = await db.select().from(alerts).where(eq(alerts.id, handledByGuest))
		expect(guestAlert).toMatchObject({ acknowledgedBy: null, closedBy: null })
		const [hostAlert] = await db.select().from(alerts).where(eq(alerts.id, handledByHost))
		expect(hostAlert).toMatchObject({
			acknowledgedBy: f.dualMemberId,
			closedBy: f.dualMemberId,
		})
		const [outing] = await db.select().from(soloOutings).where(eq(soloOutings.id, outingId))
		expect(outing).toMatchObject({ userId: f.dualMemberId, startedBy: null, endedBy: null })
	})

	it('frees the tag for a new Organization', async () => {
		const f = await sharedOperationFixture()
		await createCaller(f.guestCtx).organization.delete({ id: f.guest.id })
		const { ctx } = await signUpAndAuthenticate()
		const reused = await createCaller(ctx).organization.create({
			name: 'Reprise',
			tag: f.guest.tag,
		})
		expect(reused.tag).toBe(f.guest.tag)
	})

	it('leaves the emptied Organization out of every list, the instance administration included', async () => {
		const f = await sharedOperationFixture()
		await createCaller(f.guestCtx).organization.delete({ id: f.guest.id })

		const { ctx: managerCtx } = await signUpAndAuthenticate()
		if (!managerCtx.session) throw new Error('expected a session')
		await db.insert(instanceManagers).values({ userId: managerCtx.session.user.id })
		const manager = createCaller(managerCtx)

		const own = await createCaller(f.guestCtx).organization.list()
		expect(own.map((org) => org.id)).not.toContain(f.guest.id)
		expect(await createCaller(f.guestCtx).organization.get({ id: f.guest.id })).toBeNull()
		await expect(
			createCaller(f.guestCtx).organization.update({ id: f.guest.id, name: 'Retour' }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const adoption = await manager.instanceAdmin.listOrganizationAdoption({})
		expect(adoption.map((org) => org.id)).not.toContain(f.guest.id)
		const filters = await manager.instanceAdmin.listOrganizations()
		expect(filters.map((org) => org.id)).not.toContain(f.guest.id)
		expect(await manager.instanceAdmin.getOrganization({ organizationId: f.guest.id })).toBeNull()
	})
})

describe('organization.delete with nothing in a shared Operation', () => {
	it('leaves no row behind', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const operation = await createCaller(ctx).operation.create({
			name: 'Seule',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await createAsset(ctx, operation.id, org.id, 'VL')
		await createCaller(ctx).organization.delete({ id: org.id })

		expect(await organizationRow(org.id)).toBeUndefined()
		expect(await db.select().from(operations).where(eq(operations.id, operation.id))).toHaveLength(
			0,
		)
	})
})

describe('organization.delete during a safety follow-up', () => {
	it('refuses while an Alerte is open on one of its Moyens, and changes nothing', async () => {
		const f = await sharedOperationFixture()
		await db.insert(alerts).values({
			id: crypto.randomUUID(),
			operationId: f.operation.id,
			assetId: f.guestAssetId,
			cause: 'sos',
		})
		await expect(
			createCaller(f.guestCtx).organization.delete({ id: f.guest.id }),
		).rejects.toMatchObject({
			code: 'PRECONDITION_FAILED',
			message: ORGANIZATION_DELETION_BLOCKED_BY_SAFETY,
		})

		const row = await organizationRow(f.guest.id)
		expect(row?.deletedAt).toBeNull()
		expect(row?.name).toBe(f.guest.name)
		const guestRows = await rowsOf(f.operation.id, f.guestMemberId)
		expect(guestRows.position).toBeDefined()
		expect(guestRows.assignment?.endedAt).toBeNull()
	})

	it('refuses while a Sortie en solo is active on one of its Moyens', async () => {
		const f = await sharedOperationFixture()
		const now = new Date()
		await db.insert(soloOutings).values({
			id: crypto.randomUUID(),
			operationId: f.operation.id,
			assetId: f.temporaryAssetId,
			userId: f.guestMemberId,
			plannedEndAt: new Date(now.getTime() + 3_600_000),
			checkInIntervalMinutes: 60,
			graceMinutes: 5,
			signalLostMinutes: 30,
			nextCheckInDueAt: new Date(now.getTime() + 3_600_000),
		})
		await expect(
			createCaller(f.guestCtx).organization.delete({ id: f.guest.id }),
		).rejects.toMatchObject({ message: ORGANIZATION_DELETION_BLOCKED_BY_SAFETY })
		expect((await organizationRow(f.guest.id))?.deletedAt).toBeNull()
		const guestRows = await rowsOf(f.operation.id, f.guestMemberId)
		expect(guestRows.position).toBeDefined()
		expect(guestRows.assignment?.endedAt).toBeNull()
		expect(guestRows.journal).toHaveLength(2)
	})
})

describe('sweepExpiredTrialOrganizations with a shared Operation', () => {
	it('empties the Organization the same way', async () => {
		const f = await sharedOperationFixture()
		await createCaller(f.guestCtx).operation.update({ id: f.ownOperation.id, status: 'CLOSED' })
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, f.guest.id))
		await db
			.update(operations)
			.set({ closedAt: new Date(Date.now() - 200 * 24 * 3_600_000) })
			.where(eq(operations.id, f.ownOperation.id))

		await sweepExpiredTrialOrganizations()

		const row = await organizationRow(f.guest.id)
		expect(row?.name).toBe(DELETED_ORGANIZATION_NAME)
		expect(row?.deletedAt).not.toBeNull()
		const [temporary] = await db.select().from(assets).where(eq(assets.id, f.temporaryAssetId))
		expect(temporary?.name).toBe(ANONYMOUS_TEMPORARY_ASSET_NAME)
		expect((await rowsOf(f.operation.id, f.guestMemberId)).journal).toHaveLength(0)
		expect((await rowsOf(f.operation.id, f.dualMemberId)).journal).toHaveLength(2)
	})
})
