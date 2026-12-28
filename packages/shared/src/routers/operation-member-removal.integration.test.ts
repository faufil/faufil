import { assets, assignments, db, eq, operationMembers, pool, positions } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import { journalLinesOf } from '../testing/journal-lines'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Removing a person from an Operation used to leave their Assignment open:
// they stayed in their Moyen's crew and their phone kept feeding its position.
async function operationWithCrewMember() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const member = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: member.userId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	return { admin: createCaller(ctx), org, operation, asset, member }
}

describe('operationMember.remove ends the Assignment', () => {
	it('ends the current Assignment, keeps it in the history and logs it', async () => {
		const { admin, operation, asset, member } = await operationWithCrewMember()
		const assigned = await admin.assignment.assign({
			operationId: operation.id,
			userId: member.userId,
			assetId: asset.id,
		})

		await admin.operationMember.remove({ operationId: operation.id, userId: member.userId })

		const myCurrent = await createCaller(member.ctx).assignment.myCurrent({
			operationId: operation.id,
		})
		expect(myCurrent).toBeNull()
		expect(await admin.assignment.listActive({ operationId: operation.id })).toHaveLength(0)

		const [ended] = await db.select().from(assignments).where(eq(assignments.id, assigned.id))
		expect(ended?.endedAt).not.toBeNull()
		expect(ended?.assetId).toBe(asset.id)

		// The Journal write is not awaited by `remove`: poll for it.
		const removal = await waitFor(async () =>
			(await journalLinesOf(operation.id, 'ASSIGNMENT_CHANGED')).find((line) =>
				line.includes(`retiré de ${asset.name}`),
			),
		)
		expect(removal).toBeDefined()
	})

	it('cleans up the temporary Moyen the removed person leaves empty', async () => {
		const { admin, org, operation, member } = await operationWithCrewMember()
		const temporary = await admin.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId: member.userId,
			teamId: null,
		})

		await admin.operationMember.remove({ operationId: operation.id, userId: member.userId })

		const remaining = await db.select().from(assets).where(eq(assets.id, temporary.assetId))
		expect(remaining).toHaveLength(0)
	})

	it('no longer ties a position sent after the removal to the Moyen', async () => {
		const { admin, operation, asset, member } = await operationWithCrewMember()
		await admin.assignment.assign({
			operationId: operation.id,
			userId: member.userId,
			assetId: asset.id,
		})
		await admin.operationMember.remove({ operationId: operation.id, userId: member.userId })

		await expect(
			createCaller(member.ctx).position.report({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		const stored = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(stored).toHaveLength(0)
	})

	it('removes a member who has no Assignment without touching anything else', async () => {
		const { admin, operation, member } = await operationWithCrewMember()

		await admin.operationMember.remove({ operationId: operation.id, userId: member.userId })

		const roster = await admin.operationMember.list({ operationId: operation.id })
		expect(roster.some((row) => row.userId === member.userId)).toBe(false)
	})
})

describe('assigning someone outside the Operation is refused', () => {
	async function operationWithOutsider() {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const outsider = await signUpAndAuthenticate()
		return { admin: createCaller(ctx), org, operation, asset, outsiderId: outsider.userId }
	}

	it('assign', async () => {
		const { admin, operation, asset, outsiderId } = await operationWithOutsider()
		await expect(
			admin.assignment.assign({ operationId: operation.id, userId: outsiderId, assetId: asset.id }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('createTemporaryAssetForUser', async () => {
		const { admin, org, operation, outsiderId } = await operationWithOutsider()
		await expect(
			admin.assignment.createTemporaryAssetForUser({
				operationId: operation.id,
				organizationId: org.id,
				userId: outsiderId,
				teamId: null,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		const created = await db.select().from(assets).where(eq(assets.operationId, operation.id))
		expect(created.some((row) => row.temporary)).toBe(false)
	})
})

// The "cas rare": the coordinator can no longer place someone on
// a Moyen before they join, so the only way to arrive already assigned is an Assignment
// left open by an older removal (those are not migrated). The join keeps it.
describe('joining with an Assignment left open', () => {
	it('does not create a second Moyen', async () => {
		const { admin, org, operation, member } = await operationWithCrewMember()
		const preexisting = await admin.assignment.createTemporaryAssetForUser({
			operationId: operation.id,
			organizationId: org.id,
			userId: member.userId,
			teamId: null,
		})
		await db.delete(operationMembers).where(eq(operationMembers.userId, member.userId))
		const link = await admin.operationJoinLink.create({
			operationId: operation.id,
			role: 'ACTEUR',
			organizationId: org.id,
		})

		await createCaller(member.ctx).operationJoinLink.join({ id: link.id })

		const active = await admin.assignment.listActive({ operationId: operation.id })
		const mine = active.filter((a) => a.userId === member.userId)
		expect(mine).toHaveLength(1)
		expect(mine[0]?.assetId).toBe(preexisting.assetId)
	})
})
