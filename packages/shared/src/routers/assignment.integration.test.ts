import { and, assetPositions, assets, assignments, db, eq, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { User } from 'better-auth'

afterAll(async () => {
	await pool.end()
})

describe('assignment router', () => {
	it('assigns a User to an Asset, and reassigning ends the previous active row', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const caller = createCaller(ctx)
		const first = await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})
		expect(first.endedAt).toBeNull()

		const secondAsset = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		const second = await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: secondAsset.id,
		})
		expect(second.endedAt).toBeNull()

		const [endedFirst] = await db.select().from(assignments).where(eq(assignments.id, first.id))
		expect(endedFirst?.endedAt).not.toBeNull()

		const active = await caller.assignment.listActive({ operationId: operation.id })
		expect(active).toHaveLength(1)
		expect(active[0]?.assetId).toBe(secondAsset.id)
	})

	// The read-scoping floor: `listActive` used to be readable by any
	// logged-in caller who merely knew an operationId, no relationship to the
	// Operation required.
	it('listActive rejects a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).assignment.listActive({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('unassign ends the active assignment', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { userId } = await signUpAndAuthenticate()
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		await caller.assignment.unassign({ operationId: operation.id, userId })

		const active = await caller.assignment.listActive({ operationId: operation.id })
		expect(active).toHaveLength(0)
	})

	it('rejects assign from a caller with no Operation Role at all (FORBIDDEN)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId: targetUserId } = await signUpAndAuthenticate()
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		await expect(
			createCaller(outsiderCtx).assignment.assign({
				operationId: operation.id,
				userId: targetUserId,
				assetId: asset.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// A well-formed but foreign assetId used to slip through unchecked,
	// writing this Operation's status/notifications onto another Operation's Moyen.
	it('rejects assign when the Asset belongs to a different Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { asset: foreignAsset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(ctx).assignment.assign({
				operationId: operation.id,
				userId,
				assetId: foreignAsset.id,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('myCurrent returns null with no active assignment, then the joined row once assigned', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const userCaller = createCaller(userCtx)
		expect(await userCaller.assignment.myCurrent({ operationId: operation.id })).toBeNull()

		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})

		const assetType = await createCaller(ctx).assetType.list({ operationId: operation.id })
		const current = await userCaller.assignment.myCurrent({ operationId: operation.id })
		expect(current?.assetId).toBe(asset.id)
		expect(current?.assetName).toBe(asset.name)
		expect(current?.assetTypeName).toBe(assetType.find((t) => t.id === asset.assetTypeId)?.name)
		// The routing profile ("mode") App Terrain's summary needs
		// alongside the Type's display name.
		expect(current?.assetTypeProfile).toBe(
			assetType.find((t) => t.id === asset.assetTypeId)?.profile,
		)
		// The Moi card draws the Type's icon.
		expect(current?.assetTypeIcon).toBe(assetType.find((t) => t.id === asset.assetTypeId)?.icon)
		expect(current?.assetStatusId).toBe(asset.statusId)
		// No Team attached by `createOperationWithAssetAs` — the fields
		// must come back null, not throw or omit, since App Terrain's Chat
		// d'Équipe tab keys its empty state off this exact null.
		expect(current?.teamId).toBeNull()
		expect(current?.teamName).toBeNull()
	})

	it("myCurrent resolves the Asset's Team once one is attached", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const team = await caller.team.create({
			name: 'Équipe Nord',
			operationId: operation.id,
			organizationId: org.id,
		})
		await caller.asset.update({ id: asset.id, teamId: team.id })

		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const current = await createCaller(userCtx).assignment.myCurrent({ operationId: operation.id })
		expect(current?.teamId).toBe(team.id)
		expect(current?.teamName).toBe('Équipe Nord')
	})

	it("listMyOrganizationRoster only returns Assets from the caller's own organization", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org1 = await createOrganizationAs(ctx)
		const { operation, asset: asset1 } = await createOperationWithAssetAs(ctx, org1.id)

		const org2 = await createParticipatingOrganizationAs(ctx, operation.id)
		const asset2 = await createCaller(ctx).asset.create({
			name: 'Autre Org Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org2.id,
			operationId: operation.id,
			statusId: asset1.statusId,
		})

		const { userId: user1, ctx: user1Ctx } = await signUpAndAuthenticate()
		const { userId: user2 } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values([
			{
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: user1,
				organizationId: org1.id,
				role: 'MEMBER',
			},
			{
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: user2,
				organizationId: org2.id,
				role: 'MEMBER',
			},
		])

		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: user1,
			assetId: asset1.id,
		})
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: user2,
			assetId: asset2.id,
		})

		const roster = await createCaller(user1Ctx).assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		expect(roster).toHaveLength(1)
		expect(roster[0]?.assetId).toBe(asset1.id)
		// Each « Sur le terrain » row draws its Type's icon.
		const types = await createCaller(ctx).assetType.list({ operationId: operation.id })
		expect(roster[0]?.assetTypeIcon).toBe(types.find((t) => t.id === asset1.assetTypeId)?.icon)
	})

	it('listMyOrganizationRoster returns [] when the caller has no active assignment', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		const roster = await createCaller(outsiderCtx).assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		expect(roster).toEqual([])
	})

	// hasPosition drives the App Terrain roster's "Localiser" button: false
	// until the Asset has a current computed position, true once one lands.
	it('listMyOrganizationRoster reports hasPosition false until the Asset has a position, then true', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId: member, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: member,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId: member,
			assetId: asset.id,
		})

		const before = await createCaller(memberCtx).assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		expect(before).toHaveLength(1)
		expect(before[0]?.hasPosition).toBe(false)

		await createCaller(ctx).position.setManualPosition({
			operationId: operation.id,
			assetId: asset.id,
			lat: 48.8,
			lon: 2.3,
		})

		const after = await createCaller(memberCtx).assignment.listMyOrganizationRoster({
			operationId: operation.id,
		})
		expect(after[0]?.hasPosition).toBe(true)
	})

	it('createTemporaryAssetForUser creates a temporary Asset in a NON-empty Team and assigns the User', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const team = await caller.team.create({
			name: 'Équipe Peuplée',
			operationId: operation.id,
			organizationId: org.id,
		})
		// The Team already has one Asset.
		await caller.asset.update({ id: asset.id, teamId: team.id })

		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const assignment = await caller.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId,
			teamId: team.id,
		})
		expect(assignment.userId).toBe(userId)
		expect(assignment.endedAt).toBeNull()

		const [created] = await db.select().from(assets).where(eq(assets.id, assignment.assetId))
		expect(created?.temporary).toBe(true)
		expect(created?.teamId).toBe(team.id)
		expect(created?.name).toBe('Router Test User')
		expect(created?.organizationId).toBe(org.id)

		// The generalization: it created a second Asset in an already-populated Team.
		const teamAssets = await db.select().from(assets).where(eq(assets.teamId, team.id))
		expect(teamAssets.length).toBe(2)
	})

	it('createTemporaryAssetForUser creates a temporary Asset with no Team (sans équipe)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const assignment = await caller.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId,
			teamId: null,
		})

		const [created] = await db.select().from(assets).where(eq(assets.id, assignment.assetId))
		expect(created?.temporary).toBe(true)
		expect(created?.teamId).toBeNull()
		expect(created?.name).toBe('Router Test User')

		const active = await caller.assignment.listActive({ operationId: operation.id })
		expect(active.find((a) => a.userId === userId)?.assetId).toBe(assignment.assetId)
	})

	it('rejects createTemporaryAssetForUser from a caller with no Operation Role (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		const { userId: targetUserId } = await signUpAndAuthenticate()
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()

		await expect(
			createCaller(outsiderCtx).assignment.createTemporaryAssetForUser({
				operationId: operation.id,
				organizationId: org.id,
				userId: targetUserId,
				teamId: null,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('temporary Moyen lifecycle', () => {
	async function setUp() {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: permanentAsset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const { userId, ctx: userCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		// A temporary Moyen the User is now assigned to (createTemporaryAssetForUser).
		const created = await caller.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId,
			teamId: null,
		})
		return {
			ctx,
			caller,
			org,
			operation,
			permanentAsset,
			userId,
			userCtx,
			tempAssetId: created.assetId,
		}
	}

	function giveHistory(operationId: string, assetId: string) {
		return db.insert(assetPositions).values({
			assetId,
			operationId,
			lat: 48.85,
			lon: 2.35,
			lastCapturedAt: new Date(),
		})
	}

	it('manual reassignment DELETES a vacated temporary Moyen with no History', async () => {
		const { caller, operation, permanentAsset, userId, tempAssetId } = await setUp()

		const result = await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: permanentAsset.id,
		})

		expect(result.temporaryAssetCleanup).toMatchObject({ action: 'deleted', assetId: tempAssetId })
		const [gone] = await db.select().from(assets).where(eq(assets.id, tempAssetId))
		expect(gone).toBeUndefined()
	})

	it('manual reassignment SUGGESTS archive (never deletes) for a vacated temporary Moyen with History', async () => {
		const { caller, operation, permanentAsset, userId, tempAssetId } = await setUp()
		await giveHistory(operation.id, tempAssetId)

		const result = await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: permanentAsset.id,
		})

		expect(result.temporaryAssetCleanup).toMatchObject({
			action: 'archive-suggested',
			assetId: tempAssetId,
		})
		// Never auto-deleted, never auto-archived — the operator decides.
		const [still] = await db.select().from(assets).where(eq(assets.id, tempAssetId))
		expect(still?.archivedAt).toBeNull()

		// Archiving then hides it from the active Moyen list, keeping its row.
		await caller.asset.archive({ id: tempAssetId })
		const listed = await caller.asset.list({ operationId: operation.id })
		expect(listed.some((a) => a.id === tempAssetId)).toBe(false)
		const [archived] = await db.select().from(assets).where(eq(assets.id, tempAssetId))
		expect(archived?.archivedAt).not.toBeNull()
	})

	it('a self-service asset switch DELETES a vacated temporary Moyen with no History', async () => {
		const { caller, ctx, org, operation, userCtx, userId, permanentAsset, tempAssetId } =
			await setUp()
		const targetAsset = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: permanentAsset.statusId,
		})

		const result = await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(result.temporaryAssetCleanup).toMatchObject({
			action: 'deleted',
			assetId: tempAssetId,
		})
		expect(result.userId).toBe(userId)
		const [gone] = await db.select().from(assets).where(eq(assets.id, tempAssetId))
		expect(gone).toBeUndefined()
	})

	it('a self-service asset switch SUGGESTS archive for a vacated temporary Moyen with History', async () => {
		const { caller, ctx, org, operation, userCtx, permanentAsset, tempAssetId } = await setUp()
		await giveHistory(operation.id, tempAssetId)
		const targetAsset = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: permanentAsset.statusId,
		})

		const result = await createCaller(userCtx).assignment.changeMine({
			operationId: operation.id,
			assetId: targetAsset.id,
		})

		expect(result.temporaryAssetCleanup).toMatchObject({
			action: 'archive-suggested',
			assetId: tempAssetId,
		})
		const [still] = await db.select().from(assets).where(eq(assets.id, tempAssetId))
		expect(still?.archivedAt).toBeNull()
	})

	it('leaves a PERMANENT Moyen untouched on reassignment (no cleanup signal)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: permanentAsset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const { userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		// Put the User on a permanent Moyen, then move them to a second one.
		await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: permanentAsset.id,
		})
		const second = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: permanentAsset.statusId,
		})

		const result = await caller.assignment.assign({
			operationId: operation.id,
			userId,
			assetId: second.id,
		})

		expect(result.temporaryAssetCleanup).toBeNull()
		const [stillThere] = await db.select().from(assets).where(eq(assets.id, permanentAsset.id))
		expect(stillThere).toBeDefined()
	})
})
