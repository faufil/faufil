import { db, eq, logEntries, operationOrganizations, operations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { listInstanceOperations } from './instance-operation-list'
import {
	findInstanceOperationDetail,
	listInstanceOperationOrganizations,
} from './instance-operations'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('listInstanceOperations (instance-wide Operation list)', () => {
	it('lists Operations across every Organization, filterable by organizationId and status', async () => {
		const { ctx: creatorACtx } = await signUpAndAuthenticate()
		const orgA = await createOrganizationAs(creatorACtx)
		const { operation: opA } = await createOperationWithAssetAs(creatorACtx, orgA.id)

		const { ctx: creatorBCtx } = await signUpAndAuthenticate()
		const orgB = await createOrganizationAs(creatorBCtx)
		const { operation: opB } = await createOperationWithAssetAs(creatorBCtx, orgB.id)
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, opB.id))

		const { rows: allRows } = await listInstanceOperations({ limit: 50 })
		expect(allRows.map((row) => row.id)).toEqual(expect.arrayContaining([opA.id, opB.id]))
		const rowA = allRows.find((row) => row.id === opA.id)
		expect(rowA).toMatchObject({
			operationType: 'REAL',
			owningOrganizationId: orgA.id,
			owningOrganizationName: orgA.name,
			participantCount: 1,
		})

		const { rows: scopedToA } = await listInstanceOperations({
			organizationId: orgA.id,
			limit: 50,
		})
		expect(scopedToA.map((row) => row.id)).toEqual([opA.id])

		const { rows: activeOnly } = await listInstanceOperations({ status: 'ACTIVE', limit: 50 })
		expect(activeOnly.map((row) => row.id)).toEqual(expect.arrayContaining([opB.id]))
		expect(activeOnly.map((row) => row.id)).not.toEqual(expect.arrayContaining([opA.id]))
	})

	it('searches by part of the name, and counts each status under the same Organization and search', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const suffix = crypto.randomUUID().slice(0, 8)
		const create = (name: string) =>
			createCaller(ctx).operation.create({ name, owningOrganizationId: org.id, type: 'REAL' })
		const trail = await create(`Trail des Deux Rives ${suffix}`)
		const closedTrail = await create(`Trail de nuit ${suffix}`)
		await create(`Exercice plan blanc ${suffix}`)
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, trail.id))
		await db.update(operations).set({ status: 'CLOSED' }).where(eq(operations.id, closedTrail.id))

		const searched = await listInstanceOperations({
			organizationId: org.id,
			search: 'trail',
			status: 'ACTIVE',
			limit: 50,
		})
		expect(searched.rows.map((row) => row.id)).toEqual([trail.id])
		// The counts ignore the status filter, so every chip keeps its number.
		expect(searched.statusCounts).toEqual({ PREPARING: 0, ACTIVE: 1, CLOSED: 1 })

		const all = await listInstanceOperations({ organizationId: org.id, limit: 50 })
		expect(all.statusCounts).toEqual({ PREPARING: 1, ACTIVE: 1, CLOSED: 1 })
	})

	it('"dernière activité" is the createdAt of the Operation\'s most recent log_entries row, null when there is none', async () => {
		// Plain operation.create, deliberately not createOperationWithAssetAs: that
		// helper's own asset.create fires a fire-and-forget `system` Journal entry
		// (asset.ts, not awaited — same precedent as notifyPoiAssignment), which
		// would race this assertion. No Asset here means no such entry.
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const operation = await createCaller(creatorCtx).operation.create({
			name: 'Activity Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { rows: beforeAnyEntry } = await listInstanceOperations({
			organizationId: org.id,
			limit: 10,
		})
		expect(beforeAnyEntry[0]?.lastActivityAt).toBeNull()

		const stamp = new Date(Date.now() + 60_000)
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			kind: 'manual',
			content: 'Note de test',
			visibility: 'OPERATION',
			createdAt: stamp,
		})

		const { rows: afterEntry } = await listInstanceOperations({
			organizationId: org.id,
			limit: 10,
		})
		expect(afterEntry[0]?.lastActivityAt?.getTime()).toBe(stamp.getTime())
	})
})

describe('listInstanceOperationOrganizations (Organization filter options)', () => {
	it('lists every Organization on the instance', async () => {
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)

		const rows = await listInstanceOperationOrganizations()
		expect(rows.map((row) => row.id)).toEqual(expect.arrayContaining([org.id]))
	})
})

describe('findInstanceOperationDetail (Operation detail record, structural, unaudited)', () => {
	it('shows every participating Organization (owner flagged), every member with their role, and every Asset with its Organization', async () => {
		const { userId: ownerId, ctx: ownerCtx } = await signUpAndAuthenticate()
		const owningOrg = await createOrganizationAs(ownerCtx)
		const { operation, asset } = await createOperationWithAssetAs(ownerCtx, owningOrg.id)

		const { ctx: invitedCreatorCtx } = await signUpAndAuthenticate()
		const invitedOrg = await createOrganizationAs(invitedCreatorCtx)
		await db.insert(operationOrganizations).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			organizationId: invitedOrg.id,
		})

		const record = await findInstanceOperationDetail(operation.id)
		expect(record).not.toBeNull()
		expect(record?.organizations).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ id: owningOrg.id, isOwner: true }),
				expect.objectContaining({ id: invitedOrg.id, isOwner: false }),
			]),
		)
		expect(record?.members).toEqual(
			expect.arrayContaining([expect.objectContaining({ userId: ownerId, role: 'ADMIN' })]),
		)
		expect(record?.assets).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ id: asset.id, organizationId: owningOrg.id }),
			]),
		)
	})

	it('returns null for an unknown operationId', async () => {
		const record = await findInstanceOperationDetail(crypto.randomUUID())
		expect(record).toBeNull()
	})
})
