import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	createParticipatingOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An Operation with a crewed Moyen (its member is the reader) and a second, uncrewed one.
async function operationWithCrewedReader() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset: crewed } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
	const uncrewed = await caller.asset.create({
		name: 'Motopompe',
		assetTypeId,
		organizationId: org.id,
		operationId: operation.id,
		statusId: crewed.statusId,
	})
	const { userId: member, ctx: memberCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: member,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await caller.assignment.assign({ operationId: operation.id, userId: member, assetId: crewed.id })
	const list = () =>
		createCaller(memberCtx).assignment.listMyOrganizationUncrewedAssets({
			operationId: operation.id,
		})
	return { ctx, org, operation, caller, assetTypeId, crewed, uncrewed, member, list }
}

describe('assignment.listMyOrganizationUncrewedAssets', () => {
	it('lists only the Moyens with no current Affectation, with no position at first', async () => {
		const { list, uncrewed, assetTypeId, ctx, operation } = await operationWithCrewedReader()
		const rows = await list()
		expect(rows.map((row) => row.assetId)).toEqual([uncrewed.id])
		const types = await createCaller(ctx).assetType.list({ operationId: operation.id })
		expect(rows[0]).toMatchObject({
			assetName: 'Motopompe',
			teamName: null,
			hasPosition: false,
			assetTypeIcon: types.find((type) => type.id === assetTypeId)?.icon,
		})
	})

	it('drops a Moyen once someone is on it and lists it again when they leave', async () => {
		const { list, caller, operation, org, uncrewed } = await operationWithCrewedReader()
		const { userId: other } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: other,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await caller.assignment.assign({
			operationId: operation.id,
			userId: other,
			assetId: uncrewed.id,
		})
		expect(await list()).toEqual([])
		await caller.assignment.unassign({ operationId: operation.id, userId: other })
		expect((await list()).map((row) => row.assetId)).toEqual([uncrewed.id])
	})

	it('reports a position once the Moyen has one', async () => {
		const { list, caller, operation, uncrewed } = await operationWithCrewedReader()
		await caller.position.setManualPosition({
			operationId: operation.id,
			assetId: uncrewed.id,
			lat: 44.8,
			lon: 5.4,
		})
		expect((await list())[0]?.hasPosition).toBe(true)
	})

	it('never returns another Organization’s Moyen nor an archived one', async () => {
		const { list, caller, ctx, operation, uncrewed, crewed } = await operationWithCrewedReader()
		const otherOrg = await createParticipatingOrganizationAs(ctx, operation.id)
		await caller.asset.create({
			name: 'Autre Organisation',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: otherOrg.id,
			operationId: operation.id,
			statusId: crewed.statusId,
		})
		await caller.asset.archive({ id: uncrewed.id })
		expect(await list()).toEqual([])
	})

	it('gives an empty list to someone with no Affectation', async () => {
		const { operation } = await operationWithCrewedReader()
		const { ctx: outsider } = await signUpAndAuthenticate()
		const rows = await createCaller(outsider).assignment.listMyOrganizationUncrewedAssets({
			operationId: operation.id,
		})
		expect(rows).toEqual([])
	})
})
