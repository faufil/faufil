import { db, operationMembers, operationOrganizations, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'
import { journalLinesOf } from '../testing/journal-lines'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	nextEventOfType,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An Organization with an Operation without Moyens (its default « Team 1 » aside), its
// first Type, and a « Nord » Team.
async function seedTarget() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Comptage de mars',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const [type] = await caller.assetType.list({ operationId: operation.id })
	if (!type) throw new Error('no asset type')
	const north = await caller.team.create({
		name: 'Nord',
		operationId: operation.id,
		organizationId: org.id,
	})
	const scope = { operationId: operation.id, organizationId: org.id }
	return { ctx, userId, org, operation, type, north, scope, caller }
}

describe('assetCopy.createMany', () => {
	it('creates the rows with their Type and Team, then one Journal entry', async () => {
		const seed = await seedTarget()
		const result = await seed.caller.assetCopy.createMany({
			...seed.scope,
			rows: [
				{ name: 'VSAV 1', assetTypeId: seed.type.id, teamName: 'nord' },
				{ name: ' VSAV 2 ', assetTypeId: seed.type.id, teamName: 'Sud' },
				{ name: 'VL 1', assetTypeId: seed.type.id, teamName: null },
			],
		})
		expect(result.imported).toBe(3)

		const created = await seed.caller.asset.list({ operationId: seed.operation.id })
		const teams = await seed.caller.team.list({ operationId: seed.operation.id })
		const south = teams.find((team) => team.name === 'Sud')
		expect(teams.map((team) => team.name)).toEqual(['Team 1', 'Nord', 'Sud'])
		expect(
			created.map((asset) => [asset.name, asset.teamId, asset.assetTypeId, asset.position]),
		).toEqual(
			expect.arrayContaining([
				['VSAV 1', seed.north.id, seed.type.id, 0],
				['VSAV 2', south?.id, seed.type.id, 0],
				['VL 1', null, seed.type.id, 0],
			]),
		)

		// The Journal write is not awaited by `createMany`: poll for it.
		expect(await journalLinesOf(seed.operation.id, 'ASSETS_IMPORTED')).toEqual([
			'3 moyens importés depuis un fichier.',
		])
	})

	it('refuses a Type of another Operation and creates nothing', async () => {
		const seed = await seedTarget()
		const other = await seed.caller.operation.create({
			name: 'Autre',
			owningOrganizationId: seed.org.id,
			type: 'REAL',
		})
		const [foreignType] = await seed.caller.assetType.list({ operationId: other.id })
		if (!foreignType) throw new Error('no asset type')

		await expect(
			seed.caller.assetCopy.createMany({
				...seed.scope,
				rows: [
					{ name: 'VSAV 1', assetTypeId: seed.type.id, teamName: 'Sud' },
					{ name: 'VSAV 2', assetTypeId: foreignType.id, teamName: null },
				],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(await seed.caller.asset.list({ operationId: seed.operation.id })).toEqual([])
		const teams = await seed.caller.team.list({ operationId: seed.operation.id })
		expect(teams.map((team) => team.name)).toEqual(['Team 1', 'Nord'])
	})

	it('checks the names itself', async () => {
		const seed = await seedTarget()
		await expect(
			seed.caller.assetCopy.createMany({
				...seed.scope,
				rows: [{ name: '   ', assetTypeId: seed.type.id, teamName: null }],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			seed.caller.assetCopy.createMany({
				...seed.scope,
				rows: [{ name: 'x'.repeat(101), assetTypeId: seed.type.id, teamName: null }],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('rolls back everything when an error happens midway', async () => {
		const seed = await seedTarget()
		const { createAssets } = await import('../asset-insert')
		// The « Sud » Team is written first, then the Moyen with an unknown Type fails.
		await expect(
			createAssets({
				...seed.scope,
				rows: [{ name: 'VSAV 1', assetTypeId: generateId(), teamName: 'Sud' }],
			}),
		).rejects.toBeTruthy()

		expect(await seed.caller.asset.list({ operationId: seed.operation.id })).toEqual([])
		const teams = await seed.caller.team.list({ operationId: seed.operation.id })
		expect(teams.map((team) => team.name)).toEqual(['Team 1', 'Nord'])
	})

	it('keeps an Éditeur to their own Organization', async () => {
		const seed = await seedTarget()
		const other = await createOrganizationAs(seed.ctx)
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: seed.operation.id,
			organizationId: other.id,
		})
		const { ctx: editorCtx, userId: editorId } = await signUpAndAuthenticate()
		await addOrganizationMember(seed.org.betterAuthOrganizationId, editorId, 'EDITOR')
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: seed.operation.id,
			userId: editorId,
			organizationId: seed.org.id,
			role: 'EDITOR',
		})
		const editor = createCaller(editorCtx)
		const row = { name: 'VSAV 1', assetTypeId: seed.type.id, teamName: null }

		await expect(
			editor.assetCopy.createMany({
				operationId: seed.operation.id,
				organizationId: other.id,
				rows: [row],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		expect(await editor.assetCopy.createMany({ ...seed.scope, rows: [row] })).toEqual({
			imported: 1,
		})
	})

	it('refuses a closed Operation', async () => {
		const seed = await seedTarget()
		await seed.caller.operation.update({ id: seed.operation.id, status: 'ACTIVE' })
		await seed.caller.operation.update({ id: seed.operation.id, status: 'CLOSED' })
		await expect(
			seed.caller.assetCopy.createMany({
				...seed.scope,
				rows: [{ name: 'VSAV 1', assetTypeId: seed.type.id, teamName: null }],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('announces each created Team and Moyen in real time', async () => {
		const seed = await seedTarget()
		const subscription = await seed.caller.realtime.subscribe({ operationId: seed.operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const teamCreated = nextEventOfType(iterator, 'team.created')
		await seed.caller.assetCopy.createMany({
			...seed.scope,
			rows: [{ name: 'VSAV 1', assetTypeId: seed.type.id, teamName: 'Sud' }],
		})
		const team = await teamCreated
		const asset = await nextEventOfType(iterator, 'asset.created')
		await iterator.return?.()
		expect(team).toMatchObject({ name: 'Sud', operationId: seed.operation.id })
		expect(asset).toMatchObject({ name: 'VSAV 1', operationId: seed.operation.id })
	})
})
