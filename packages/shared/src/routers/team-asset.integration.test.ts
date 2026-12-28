import {
	and,
	assets,
	authMembers,
	db,
	eq,
	operationMembers,
	pool,
	positions,
	teams,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

describe('team + asset routers', () => {
	it('creates a Team and an Asset, immutably attached to Organization/Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Team/Asset Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const team = await caller.team.create({
			name: 'Alpha Team',
			operationId: operation.id,
			organizationId: org.id,
		})
		expect(team.operationId).toBe(operation.id)

		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')

		const asset = await caller.asset.create({
			name: 'Ambulance 3',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			teamId: team.id,
			statusId: activeStatus.id,
		})

		expect(asset.teamId).toBe(team.id)
		expect(asset.organizationId).toBe(org.id)
	})

	it('gates Team/Asset writes by Operation Role, not Organization Role', async () => {
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const operation = await createCaller(creatorCtx).operation.create({
			name: 'Operation-Role-Gated Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		// An Organization Admin with no Operation Role at all — Organization Role
		// alone must no longer be sufficient to write Teams/Assets in this Operation.
		const { userId: orgAdminUserId, ctx: orgAdminCtx } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: orgAdminUserId,
			role: 'member',
			organizationRole: 'ADMIN',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await expect(
			createCaller(orgAdminCtx).team.create({
				name: 'Should Not Exist',
				operationId: operation.id,
				organizationId: org.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// Demoted to Operation Observer — still FORBIDDEN despite being an
		// Organization Admin.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: orgAdminUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(
			createCaller(orgAdminCtx).team.create({
				name: 'Still Should Not Exist',
				operationId: operation.id,
				organizationId: org.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// Self-promoted to Operation Editor — now allowed, scoped to their own org.
		await createCaller(orgAdminCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'EDITOR',
		})
		const team = await createCaller(orgAdminCtx).team.create({
			name: 'Now Allowed',
			operationId: operation.id,
			organizationId: org.id,
		})
		expect(team.name).toBe('Now Allowed')
	})

	// A teamId/assetTypeId/statusId from another Operation's catalog used to
	// reach the write unchecked, mixing that other Operation's data onto this Asset.
	it('rejects asset.create/update with a teamId, assetTypeId or statusId from a different Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Cross-Op Foreign Id Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const otherOperation = await caller.operation.create({
			name: 'Cross-Op Foreign Id Op (other)',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const activeStatus = statuses.find((s) => s.code === 'active')
		if (!activeStatus) throw new Error('active status not seeded')
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)

		const foreignTeam = await caller.team.create({
			name: 'Foreign Team',
			operationId: otherOperation.id,
			organizationId: org.id,
		})
		const foreignAssetTypeId = await defaultAssetTypeId(ctx, otherOperation.id)
		const otherStatuses = await caller.assetStatus.list({ operationId: otherOperation.id })
		const foreignStatusId = otherStatuses[0]?.id
		if (!foreignStatusId) throw new Error('no status seeded on the other Operation')

		await expect(
			caller.asset.create({
				name: 'Moyen Équipe Étrangère',
				assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				teamId: foreignTeam.id,
				statusId: activeStatus.id,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		await expect(
			caller.asset.create({
				name: 'Moyen Type Étranger',
				assetTypeId: foreignAssetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: activeStatus.id,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		await expect(
			caller.asset.create({
				name: 'Moyen Statut Étranger',
				assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId: foreignStatusId,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const asset = await caller.asset.create({
			name: 'Moyen Valide',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId: activeStatus.id,
		})
		await expect(
			caller.asset.update({ id: asset.id, teamId: foreignTeam.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})
})

describe('Team/Asset ordering', () => {
	async function activeStatusId(ctx: Context, operationId: string): Promise<string> {
		const statuses = await createCaller(ctx).assetStatus.list({ operationId })
		const status = statuses.find((s) => s.code === 'active')
		if (!status) throw new Error('active status not seeded')
		return status.id
	}

	// `operation.create` seeds one default Team (operation.ts) so the operator has
	// somewhere to put Assets immediately — a fixture these tests don't want, since
	// they need to reason about an exact, predictable set of Teams.
	async function clearSeededDefaultTeam(ctx: Context, operationId: string): Promise<void> {
		const caller = createCaller(ctx)
		for (const team of await caller.team.list({ operationId })) {
			await caller.team.delete({ id: team.id })
		}
	}

	it('appends a newly created Team/Asset at the end of its own périmètre', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Append Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(ctx, operation.id)

		const teamA = await caller.team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await caller.team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})
		expect(teamA.position).toBe(0)
		expect(teamB.position).toBe(1)

		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const statusId = await activeStatusId(ctx, operation.id)
		const first = await caller.asset.create({
			name: 'Moyen 1',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamA.id,
			statusId,
		})
		const second = await caller.asset.create({
			name: 'Moyen 2',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamA.id,
			statusId,
		})
		expect(first.position).toBe(0)
		expect(second.position).toBe(1)

		// A different périmètre (Team B) starts its own numbering at 0, independent of
		// Team A's.
		const third = await caller.asset.create({
			name: 'Moyen 3',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamB.id,
			statusId,
		})
		expect(third.position).toBe(0)

		// The "sans équipe" bucket is its own périmètre too.
		const unassigned = await caller.asset.create({
			name: 'Moyen 4',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId,
		})
		expect(unassigned.position).toBe(0)
	})

	it('team.list / asset.list sort by position, tie-broken by createdAt then id', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Sort Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(ctx, operation.id)

		const teamA = await caller.team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await caller.team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})

		const listedBefore = await caller.team.list({ operationId: operation.id })
		expect(listedBefore.map((t) => t.id)).toEqual([teamA.id, teamB.id])

		await caller.team.reorder({ operationId: operation.id, orderedIds: [teamB.id, teamA.id] })
		const listedAfter = await caller.team.list({ operationId: operation.id })
		expect(listedAfter.map((t) => t.id)).toEqual([teamB.id, teamA.id])

		// Acceptance criterion — two rows sharing the same `position` (the
		// migration's transitional state) must not swap order from one read to the
		// next: the tie is broken deterministically by createdAt, then id, never by
		// read order.
		await db.update(teams).set({ position: 0 }).where(eq(teams.id, teamA.id))
		await db.update(teams).set({ position: 0 }).where(eq(teams.id, teamB.id))
		const readOne = await caller.team.list({ operationId: operation.id })
		const readTwo = await caller.team.list({ operationId: operation.id })
		expect(readOne.map((t) => t.id)).toEqual(readTwo.map((t) => t.id))
	})

	it('asset.reorder is scoped per Team, never touching another Team’s numbering', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Scope Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const team = await caller.team.create({
			name: 'Scoped Team',
			operationId: operation.id,
			organizationId: org.id,
		})
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const statusId = await activeStatusId(ctx, operation.id)

		const teamAssets = []
		for (const name of ['Moyen A', 'Moyen B', 'Moyen C']) {
			teamAssets.push(
				await caller.asset.create({
					name,
					assetTypeId,
					organizationId: org.id,
					operationId: operation.id,
					teamId: team.id,
					statusId,
				}),
			)
		}
		const unassigned = await caller.asset.create({
			name: 'Moyen Sans Équipe',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId,
		})

		const reversedTeamOrder = [...teamAssets].reverse().map((a) => a.id)
		const returned = await caller.asset.reorder({
			operationId: operation.id,
			teamId: team.id,
			orderedIds: reversedTeamOrder,
		})
		expect(returned.map((a) => a.id)).toEqual(reversedTeamOrder)
		expect(returned.map((a) => a.position)).toEqual(returned.map((_, i) => i))

		// The "sans équipe" bucket's own single row is untouched (still position 0).
		const reloadedUnassigned = await caller.asset.list({ operationId: operation.id })
		const unassignedRow = reloadedUnassigned.find((a) => a.id === unassigned.id)
		expect(unassignedRow?.position).toBe(0)

		const reloaded = await caller.asset.list({ operationId: operation.id })
		const teamRows = reloaded.filter((a) => a.teamId === team.id)
		expect(teamRows.map((a) => a.id)).toEqual(reversedTeamOrder)
	})

	it('asset.update moving an Asset to a different Team appends it at that Team’s end', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Move Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(ctx, operation.id)
		const teamA = await caller.team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await caller.team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const statusId = await activeStatusId(ctx, operation.id)

		// Team B already has two Assets (positions 0, 1) before the move.
		await caller.asset.create({
			name: 'Moyen B1',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamB.id,
			statusId,
		})
		await caller.asset.create({
			name: 'Moyen B2',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamB.id,
			statusId,
		})
		// This Asset carries `position: 0` from Team A — moving it must not carry that
		// stale position into Team B, where 0 and 1 are already taken.
		const moved = await caller.asset.create({
			name: 'Moyen A1',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamA.id,
			statusId,
		})
		expect(moved.position).toBe(0)

		const updated = await caller.asset.update({ id: moved.id, teamId: teamB.id })
		expect(updated.position).toBe(2)

		const teamBAssets = (await caller.asset.list({ operationId: operation.id })).filter(
			(a) => a.teamId === teamB.id,
		)
		expect(teamBAssets.map((a) => a.name)).toEqual(['Moyen B1', 'Moyen B2', 'Moyen A1'])

		// Moving it back out to "sans équipe" appends it there too, not a stale position.
		const unassignedBefore = await caller.asset.create({
			name: 'Moyen Sans Équipe',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			statusId,
		})
		expect(unassignedBefore.position).toBe(0)
		const backToUnassigned = await caller.asset.update({ id: moved.id, teamId: null })
		expect(backToUnassigned.position).toBe(1)
	})

	it('rejects a reorder list that is not exactly the périmètre’s own set', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Reject Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const teamA = await caller.team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await caller.team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const statusId = await activeStatusId(ctx, operation.id)
		const assetInTeamA = await caller.asset.create({
			name: 'Moyen A',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamA.id,
			statusId,
		})
		const assetInTeamB = await caller.asset.create({
			name: 'Moyen B',
			assetTypeId,
			organizationId: org.id,
			operationId: operation.id,
			teamId: teamB.id,
			statusId,
		})

		// Missing id: the périmètre has one Asset, submitting an empty list omits it.
		await expect(
			caller.asset.reorder({ operationId: operation.id, teamId: teamA.id, orderedIds: [] }),
		).rejects.toThrow(/missing-id/)

		// Unknown id: an Asset belonging to a *different* Team is foreign to this
		// périmètre, even though it belongs to the same Operation.
		await expect(
			caller.asset.reorder({
				operationId: operation.id,
				teamId: teamA.id,
				orderedIds: [assetInTeamA.id, assetInTeamB.id],
			}),
		).rejects.toThrow(/unknown-id/)

		// Duplicate id.
		await expect(
			caller.asset.reorder({
				operationId: operation.id,
				teamId: teamA.id,
				orderedIds: [assetInTeamA.id, assetInTeamA.id],
			}),
		).rejects.toThrow(/duplicate-id/)

		// Team reorder: unknown id (an id from a wholly different Operation).
		await expect(
			caller.team.reorder({
				operationId: operation.id,
				orderedIds: [teamA.id, teamB.id, crypto.randomUUID()],
			}),
		).rejects.toThrow(/unknown-id/)
	})

	it('a reorder is idempotent — resubmitting the same order is a no-op renumbering', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Order Idempotence Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(ctx, operation.id)
		const teamA = await caller.team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await caller.team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})

		const order = [teamB.id, teamA.id]
		const first = await caller.team.reorder({ operationId: operation.id, orderedIds: order })
		const second = await caller.team.reorder({ operationId: operation.id, orderedIds: order })
		expect(first.map((t) => t.id)).toEqual(order)
		expect(second.map((t) => t.id)).toEqual(order)
		expect(second.map((t) => t.position)).toEqual([0, 1])
	})

	it('gates Team/Asset reorder by Operation Role (Observer forbidden, Editor allowed)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Order Role Gate Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(adminCtx, operation.id)
		const teamA = await createCaller(adminCtx).team.create({
			name: 'Team A',
			operationId: operation.id,
			organizationId: org.id,
		})
		const teamB = await createCaller(adminCtx).team.create({
			name: 'Team B',
			operationId: operation.id,
			organizationId: org.id,
		})

		const { userId: observerUserId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(
			createCaller(observerCtx).team.reorder({
				operationId: operation.id,
				orderedIds: [teamB.id, teamA.id],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await db
			.update(operationMembers)
			.set({ role: 'EDITOR' })
			.where(
				and(
					eq(operationMembers.operationId, operation.id),
					eq(operationMembers.userId, observerUserId),
				),
			)
		const reordered = await createCaller(observerCtx).team.reorder({
			operationId: operation.id,
			orderedIds: [teamB.id, teamA.id],
		})
		expect(reordered.map((t) => t.id)).toEqual([teamB.id, teamA.id])
	})

	// Review fix — an Éditeur's write scope is per-Organization,
	// same as team.create/update. A multi-org Operation's périmètre can span
	// Teams/Assets from an Organization the caller has no edit rights over
	// anywhere else in this router; reorder must reject that exactly like a
	// single-entity write would, not fall back to the bare Operation Role.
	it('team.reorder rejects an Éditeur whose Organization does not own every Team in the périmètre', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const ownOrg = await createOrganizationAs(adminCtx)
		const otherOrg = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Order Cross Org Op',
			owningOrganizationId: ownOrg.id,
			type: 'REAL',
		})
		await clearSeededDefaultTeam(adminCtx, operation.id)
		const ownTeam = await createCaller(adminCtx).team.create({
			name: 'Own Org Team',
			operationId: operation.id,
			organizationId: ownOrg.id,
		})
		// Another Organization's Team on the same Operation, inserted directly (that
		// Org needn't itself be a participant for the FK) — the only thing under test
		// is that its presence in the périmètre blocks a foreign Éditeur.
		const foreignTeam = await db
			.insert(teams)
			.values({
				id: generateId(),
				name: 'Other Org Team',
				operationId: operation.id,
				organizationId: otherOrg.id,
			})
			.returning()
			.then(([row]) => row)
		if (!foreignTeam) throw new Error('insert did not return a row')

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorUserId,
			organizationId: ownOrg.id,
			role: 'EDITOR',
		})

		await expect(
			createCaller(editorCtx).team.reorder({
				operationId: operation.id,
				orderedIds: [foreignTeam.id, ownTeam.id],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// An Operation Admin, by contrast, may reorder across every Organization's
		// Teams at once — unaffected by this fix.
		const reordered = await createCaller(adminCtx).team.reorder({
			operationId: operation.id,
			orderedIds: [foreignTeam.id, ownTeam.id],
		})
		expect(reordered.map((t) => t.id)).toEqual([foreignTeam.id, ownTeam.id])
	})

	it('asset.reorder rejects an Éditeur whose Organization does not own every Asset in the périmètre', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const ownOrg = await createOrganizationAs(adminCtx)
		const otherOrg = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Order Cross Org Asset Op',
			owningOrganizationId: ownOrg.id,
			type: 'REAL',
		})
		const assetTypeId = await defaultAssetTypeId(adminCtx, operation.id)
		const statusId = await activeStatusId(adminCtx, operation.id)
		const ownAsset = await createCaller(adminCtx).asset.create({
			name: 'Own Org Moyen',
			assetTypeId,
			organizationId: ownOrg.id,
			operationId: operation.id,
			statusId,
		})
		// Another Organization's unassigned ("sans équipe") Asset on the same
		// Operation, inserted directly — the "sans équipe" bucket is exactly the
		// périmètre the review flagged as spanning every participating Organization.
		const foreignAsset = await db
			.insert(assets)
			.values({
				id: generateId(),
				name: 'Other Org Moyen',
				assetTypeId,
				organizationId: otherOrg.id,
				operationId: operation.id,
				statusId,
			})
			.returning()
			.then(([row]) => row)
		if (!foreignAsset) throw new Error('insert did not return a row')

		const { userId: editorUserId, ctx: editorCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorUserId,
			organizationId: ownOrg.id,
			role: 'EDITOR',
		})

		await expect(
			createCaller(editorCtx).asset.reorder({
				operationId: operation.id,
				teamId: null,
				orderedIds: [foreignAsset.id, ownAsset.id],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const reordered = await createCaller(adminCtx).asset.reorder({
			operationId: operation.id,
			teamId: null,
			orderedIds: [foreignAsset.id, ownAsset.id],
		})
		expect(reordered.map((a) => a.id)).toEqual([foreignAsset.id, ownAsset.id])
	})

	// The read-scoping floor: `asset.list`/`team.list`/`team.get` used
	// to be readable (`operationId` even optional on the first two) by any
	// logged-in caller with no relationship to the Operation at all.
	it('asset.list/team.list/team.get reject a caller with no membership on the Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Team/Asset Authz Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const team = await caller.team.create({
			name: 'Alpha Team',
			operationId: operation.id,
			organizationId: org.id,
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const stranger = createCaller(strangerCtx)
		await expect(stranger.asset.list({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(stranger.team.list({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(stranger.team.get({ id: team.id })).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
