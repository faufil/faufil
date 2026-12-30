// What each row of the instance Operation list carries for the Vue d'ensemble and the
// Opérations page: owning Organization, faces of the participants, Moyens à jour.
import {
	agents,
	assetPositions,
	db,
	eq,
	logEntries,
	operationMembers,
	operations,
	organizations,
	pool,
	users,
} from '@faufil/db'
import { STALE_AFTER_MS, serverConfig } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listInstanceOperations } from './instance-operation-list'
import { countPoolQueries } from './testing/count-pool-queries'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const ownPhoto = () => `${serverConfig().apiBaseUrl}/api/uploads/files/${crypto.randomUUID()}.webp`

async function ownedOperation() {
	const { userId, ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	return { userId, ctx, org, operation, asset }
}

async function rowOf(organizationId: string, operationId: string) {
	const { rows } = await listInstanceOperations({ organizationId, limit: 50 })
	return rows.find((row) => row.id === operationId)
}

async function addMember(
	operationId: string,
	organizationId: string,
	name: string,
	image: string | null,
) {
	const { userId } = await signUpAndAuthenticate()
	await db.update(users).set({ name, image }).where(eq(users.id, userId))
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId,
		organizationId,
		role: 'MEMBER',
	})
	return userId
}

async function placePosition(assetId: string, operationId: string, lastCapturedAt: Date) {
	await db
		.insert(assetPositions)
		.values({ assetId, operationId, lat: 45.2, lon: 5.7, lastCapturedAt })
}

describe('listInstanceOperations rows', () => {
	it('an open Operation counts its non-archived Moyens and those fresh, a closed one says null', async () => {
		const { ctx, org, operation, asset } = await ownedOperation()
		const caller = createCaller(ctx)
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, operation.id))
		await placePosition(asset.id, operation.id, new Date())

		const statusId =
			(await caller.assetStatus.list({ operationId: operation.id })).find(
				(s) => s.code === 'active',
			)?.id ?? ''
		const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
		const create = (name: string) =>
			caller.asset.create({
				name,
				assetTypeId,
				organizationId: org.id,
				operationId: operation.id,
				statusId,
			})
		const stale = await create('Ambulance 2')
		await placePosition(stale.id, operation.id, new Date(Date.now() - STALE_AFTER_MS - 60_000))
		const archived = await create('Ambulance 3')
		await placePosition(archived.id, operation.id, new Date())
		await caller.asset.archive({ id: archived.id })

		expect(await rowOf(org.id, operation.id)).toMatchObject({ totalAssets: 2, freshAssets: 1 })

		await db.update(operations).set({ status: 'CLOSED' }).where(eq(operations.id, operation.id))
		expect(await rowOf(org.id, operation.id)).toMatchObject({
			totalAssets: null,
			freshAssets: null,
		})
	})

	it('an open Operation without any Moyen counts zero of zero', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const operation = await createCaller(ctx).operation.create({
			name: 'Sans Moyen',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, operation.id))

		expect(await rowOf(org.id, operation.id)).toMatchObject({ totalAssets: 0, freshAssets: 0 })
	})

	it('three participants at most, Agents left out, a real photo first, an external one null', async () => {
		const { org, operation } = await ownedOperation()
		const external = await addMember(
			operation.id,
			org.id,
			'Aline Externe',
			'https://exemple.org/a.png',
		)
		const photo = ownPhoto()
		const withPhoto = await addMember(operation.id, org.id, 'Zoé Photo', photo)
		const agent = await addMember(operation.id, org.id, 'Agent Aaron', ownPhoto())
		await db.insert(agents).values({ userId: agent })
		await addMember(operation.id, org.id, 'Bruno Sans', null)

		const row = await rowOf(org.id, operation.id)
		const participants = row?.participants ?? []
		expect(participants).toHaveLength(3)
		// The creator, Aline, Zoé and Bruno: the Agent is not counted.
		expect(row?.participantCount).toBe(4)
		expect(participants[0]).toEqual({ id: withPhoto, name: 'Zoé Photo', image: photo })
		expect(participants.map((person) => person.id)).not.toContain(agent)
		expect(participants.find((person) => person.id === external)?.image ?? null).toBeNull()
	})

	it('an Operation without participant lists no face', async () => {
		const { org, operation } = await ownedOperation()
		await db.delete(operationMembers).where(eq(operationMembers.operationId, operation.id))

		expect(await rowOf(org.id, operation.id)).toMatchObject({
			participants: [],
			participantCount: 0,
		})
	})

	it('carries the owning Organization tag and logo, all null once it is gone', async () => {
		const { org, operation } = await ownedOperation()
		const logoUrl = 'https://exemple.org/logo.png'
		await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))

		expect(await rowOf(org.id, operation.id)).toMatchObject({
			owningOrganizationTag: org.tag,
			owningOrganizationLogoUrl: logoUrl,
		})

		await db
			.update(operations)
			.set({ owningOrganizationId: null })
			.where(eq(operations.id, operation.id))
		expect(await rowOf(org.id, operation.id)).toMatchObject({
			owningOrganizationName: null,
			owningOrganizationTag: null,
			owningOrganizationLogoUrl: null,
		})
	})

	it('issues the same number of queries for one row as for three', async () => {
		const one = await ownedOperation()
		const three = await ownedOperation()
		for (const name of ['Deux', 'Trois']) {
			const extra = await createCaller(three.ctx).operation.create({
				name,
				owningOrganizationId: three.org.id,
				type: 'REAL',
			})
			await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, extra.id))
		}
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, one.operation.id))

		const queriesFor = (organizationId: string) =>
			countPoolQueries(() => listInstanceOperations({ organizationId, limit: 50 }))
		expect(await queriesFor(three.org.id)).toBe(await queriesFor(one.org.id))
	})

	it("sort 'activity' puts the latest Journal entry first, without a cursor", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const create = (name: string) =>
			createCaller(ctx).operation.create({ name, owningOrganizationId: org.id, type: 'REAL' })
		const older = await create('Plus ancienne')
		const newer = await create('Plus récente')
		await create('Sans note')
		const note = (operationId: string, aheadMs: number) =>
			db.insert(logEntries).values({
				id: crypto.randomUUID(),
				operationId,
				kind: 'manual',
				content: 'Note',
				visibility: 'OPERATION',
				createdAt: new Date(Date.now() + aheadMs),
			})
		await note(newer.id, 30_000)
		await note(older.id, 60_000)

		const byActivity = await listInstanceOperations({
			organizationId: org.id,
			sort: 'activity',
			limit: 2,
		})
		expect(byActivity.rows.map((row) => row.id)).toEqual([older.id, newer.id])
		expect(byActivity.nextCursor).toBeNull()
	})
})
