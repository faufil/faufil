import {
	assets,
	assignments,
	db,
	eq,
	operationMembers,
	operationOrganizations,
	pool,
	trackers,
} from '@faufil/db'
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
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

async function availableStatusId(ctx: Context, operationId: string) {
	const statuses = await createCaller(ctx).assetStatus.list({ operationId })
	const available = statuses.find((status) => status.code === 'available')
	if (!available) throw new Error('available status not seeded')
	return available.id
}

async function createOperation(ctx: Context, organizationId: string, name: string) {
	return createCaller(ctx).operation.create({
		name,
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
}

async function addAsset(
	ctx: Context,
	input: {
		operationId: string
		organizationId: string
		name: string
		teamId?: string
		assetTypeId?: string
	},
) {
	const caller = createCaller(ctx)
	const [firstType] = await caller.assetType.list({ operationId: input.operationId })
	if (!firstType) throw new Error('no asset type')
	return caller.asset.create({
		name: input.name,
		operationId: input.operationId,
		organizationId: input.organizationId,
		teamId: input.teamId,
		assetTypeId: input.assetTypeId ?? firstType.id,
		statusId: await availableStatusId(ctx, input.operationId),
	})
}

// An Organization with a previous Operation holding two Teams and three Moyens, and
// a new, empty Operation to copy them into.
async function seedSource() {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const caller = createCaller(ctx)
	const source = await createOperation(ctx, org.id, 'Comptage de janvier')
	const target = await createOperation(ctx, org.id, 'Comptage de février')
	const north = await caller.team.create({
		name: 'Nord',
		operationId: source.id,
		organizationId: org.id,
	})
	const south = await caller.team.create({
		name: 'Sud',
		operationId: source.id,
		organizationId: org.id,
	})
	const drone = await caller.assetType.create({
		operationId: source.id,
		name: 'Drone de repérage',
		profile: 'aerial',
		icon: 'Drone',
	})
	const vsav1 = await addAsset(ctx, {
		operationId: source.id,
		organizationId: org.id,
		name: 'VSAV 1',
		teamId: north.id,
	})
	const vsav2 = await addAsset(ctx, {
		operationId: source.id,
		organizationId: org.id,
		name: 'VSAV 2',
		teamId: north.id,
		assetTypeId: drone.id,
	})
	const vl = await addAsset(ctx, {
		operationId: source.id,
		organizationId: org.id,
		name: 'Drone 3',
		teamId: south.id,
		assetTypeId: drone.id,
	})
	return { ctx, userId, org, source, target, north, south, vsav1, vsav2, vl }
}

describe('assetCopy', () => {
	it('copies Moyens with their Type, Team and order, without people or positions', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		await db.insert(assignments).values({
			id: generateId(),
			operationId: seed.source.id,
			userId: seed.userId,
			assetId: seed.vsav1.id,
		})
		await caller.team.create({
			name: 'nord',
			operationId: seed.target.id,
			organizationId: seed.org.id,
		})
		const teamsBefore = await caller.team.list({ operationId: seed.target.id })

		const result = await caller.assetCopy.copy({
			operationId: seed.target.id,
			organizationId: seed.org.id,
			sourceOperationId: seed.source.id,
			assetIds: [seed.vl.id, seed.vsav1.id, seed.vsav2.id],
		})
		expect(result.copied).toBe(3)

		const copied = await caller.asset.list({ operationId: seed.target.id })
		const teams = await caller.team.list({ operationId: seed.target.id })
		const types = await caller.assetType.list({ operationId: seed.target.id })
		const teamName = (id: string | null) => teams.find((team) => team.id === id)?.name
		const typeName = (id: string) => types.find((type) => type.id === id)?.name

		expect(copied.map((asset) => [asset.name, teamName(asset.teamId)])).toEqual([
			['VSAV 1', 'nord'],
			['Drone 3', 'Sud'],
			['VSAV 2', 'nord'],
		])
		// « nord » was reused, « Sud » created once.
		expect(teams).toHaveLength(teamsBefore.length + 1)
		const inNorth = copied.filter((asset) => teamName(asset.teamId) === 'nord')
		expect(inNorth.map((asset) => [asset.name, asset.position])).toEqual([
			['VSAV 1', 0],
			['VSAV 2', 1],
		])
		// The drone Type, missing here, is copied once for both Moyens, at the end.
		const droneTypes = types.filter((type) => type.name === 'Drone de repérage')
		expect(droneTypes).toHaveLength(1)
		expect(droneTypes[0]?.profile).toBe('aerial')
		expect(types.at(-1)?.name).toBe('Drone de repérage')
		expect(typeName(copied.find((asset) => asset.name === 'Drone 3')?.assetTypeId ?? '')).toBe(
			'Drone de repérage',
		)

		const available = await availableStatusId(seed.ctx, seed.target.id)
		expect(copied.every((asset) => asset.statusId === available)).toBe(true)
		const crew = await db
			.select()
			.from(assignments)
			.where(eq(assignments.operationId, seed.target.id))
		expect(crew).toHaveLength(0)

		const journal = await journalLinesOf(seed.target.id, 'ASSETS_COPIED')
		expect(journal).toEqual(['3 moyens repris de « Comptage de janvier ».'])
	})

	it('keeps the copy independent from the original', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		await caller.assetCopy.copy({
			operationId: seed.target.id,
			organizationId: seed.org.id,
			sourceOperationId: seed.source.id,
			assetIds: [seed.vsav1.id, seed.vsav2.id],
		})
		await caller.asset.update({ id: seed.vsav1.id, name: 'Renommé' })
		await caller.asset.delete({ id: seed.vsav2.id })

		const copied = await caller.asset.list({ operationId: seed.target.id })
		expect(copied.map((asset) => asset.name).sort()).toEqual(['VSAV 1', 'VSAV 2'])
	})

	it('lists sources and marks Moyens already present', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		const scope = { operationId: seed.target.id, organizationId: seed.org.id }

		const sources = await caller.assetCopy.sources(scope)
		expect(sources.map((source) => [source.name, source.assetCount])).toEqual([
			['Comptage de janvier', 3],
		])

		await caller.assetCopy.copy({
			...scope,
			sourceOperationId: seed.source.id,
			assetIds: [seed.vsav1.id],
		})
		const preview = await caller.assetCopy.preview({ ...scope, sourceOperationId: seed.source.id })
		expect(preview.teams.map((team) => team.name)).toEqual(['Nord', 'Sud'])
		expect(preview.assets.map((asset) => [asset.name, asset.alreadyPresent])).toEqual([
			['VSAV 1', true],
			['VSAV 2', false],
			['Drone 3', false],
		])
	})

	it('leaves out temporary, archived and Faux Moyens', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		await db.update(assets).set({ temporary: true }).where(eq(assets.id, seed.vsav1.id))
		await db.update(assets).set({ archivedAt: new Date() }).where(eq(assets.id, seed.vsav2.id))
		await db.insert(trackers).values({
			id: generateId(),
			operationId: seed.source.id,
			kind: 'fake',
			label: 'Faux',
			secretHash: generateId(),
			assetId: seed.vl.id,
		})
		const scope = { operationId: seed.target.id, organizationId: seed.org.id }

		expect(await caller.assetCopy.sources(scope)).toEqual([])
		const preview = await caller.assetCopy.preview({ ...scope, sourceOperationId: seed.source.id })
		expect(preview.assets).toEqual([])
		await expect(
			caller.assetCopy.copy({
				...scope,
				sourceOperationId: seed.source.id,
				assetIds: [seed.vsav1.id],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('copies nothing when one id is not a Moyen of this Organization there', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		const typesBefore = await caller.assetType.list({ operationId: seed.target.id })
		const teamsBefore = await caller.team.list({ operationId: seed.target.id })

		await expect(
			caller.assetCopy.copy({
				operationId: seed.target.id,
				organizationId: seed.org.id,
				sourceOperationId: seed.source.id,
				assetIds: [seed.vsav2.id, generateId()],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		expect(await caller.asset.list({ operationId: seed.target.id })).toEqual([])
		expect(await caller.assetType.list({ operationId: seed.target.id })).toHaveLength(
			typesBefore.length,
		)
		expect(await caller.team.list({ operationId: seed.target.id })).toHaveLength(teamsBefore.length)
	})

	it('rolls back everything when an error happens midway', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		const { copyAssets, loadSourceAssets } = await import('../asset-copy')
		const sources = await loadSourceAssets(seed.source.id, seed.org.id)
		const drone = sources.find((source) => source.typeProfile === 'aerial')
		if (!drone) throw new Error('expected a drone Moyen')
		// The drone Type is written first, then a Type with an unknown profile fails.
		const failing = [drone, { ...drone, typeName: 'Inconnu', typeProfile: 'bogus' as never }]
		const typesBefore = await caller.assetType.list({ operationId: seed.target.id })
		const teamsBefore = await caller.team.list({ operationId: seed.target.id })

		await expect(
			copyAssets({ operationId: seed.target.id, organizationId: seed.org.id, sources: failing }),
		).rejects.toBeTruthy()

		expect(await caller.assetType.list({ operationId: seed.target.id })).toEqual(typesBefore)
		expect(await caller.asset.list({ operationId: seed.target.id })).toEqual([])
		expect(await caller.team.list({ operationId: seed.target.id })).toEqual(teamsBefore)
	})

	it('stops an Éditeur at another Organization and at an Operation they are not in', async () => {
		const seed = await seedSource()
		const other = await createOrganizationAs(seed.ctx)
		const { ctx: editorCtx, userId: editorId } = await signUpAndAuthenticate()
		await addOrganizationMember(seed.org.betterAuthOrganizationId, editorId, 'EDITOR')
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: seed.target.id,
			organizationId: other.id,
		})
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: seed.target.id,
			userId: editorId,
			organizationId: seed.org.id,
			role: 'EDITOR',
		})
		const editor = createCaller(editorCtx)

		await expect(
			editor.assetCopy.sources({ operationId: seed.target.id, organizationId: other.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		// Not a member of the source Operation.
		expect(
			await editor.assetCopy.sources({ operationId: seed.target.id, organizationId: seed.org.id }),
		).toEqual([])
		await expect(
			editor.assetCopy.copy({
				operationId: seed.target.id,
				organizationId: seed.org.id,
				sourceOperationId: seed.source.id,
				assetIds: [seed.vsav1.id],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it("never shows another Organization's Moyens", async () => {
		const seed = await seedSource()
		const other = await createOrganizationAs(seed.ctx)
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: seed.source.id,
			organizationId: other.id,
		})
		const foreign = await addAsset(seed.ctx, {
			operationId: seed.source.id,
			organizationId: other.id,
			name: 'Moyen voisin',
		})
		const caller = createCaller(seed.ctx)
		const scope = { operationId: seed.target.id, organizationId: seed.org.id }

		const [source] = await caller.assetCopy.sources(scope)
		expect(source?.assetCount).toBe(3)
		const preview = await caller.assetCopy.preview({ ...scope, sourceOperationId: seed.source.id })
		expect(preview.assets.map((asset) => asset.name)).not.toContain('Moyen voisin')
		await expect(
			caller.assetCopy.copy({
				...scope,
				sourceOperationId: seed.source.id,
				assetIds: [foreign.id],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('refuses a closed Operation', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		await caller.operation.update({ id: seed.target.id, status: 'ACTIVE' })
		await caller.operation.update({ id: seed.target.id, status: 'CLOSED' })
		await expect(
			caller.assetCopy.copy({
				operationId: seed.target.id,
				organizationId: seed.org.id,
				sourceOperationId: seed.source.id,
				assetIds: [seed.vsav1.id],
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('announces each copied Moyen in real time', async () => {
		const seed = await seedSource()
		const caller = createCaller(seed.ctx)
		const subscription = await caller.realtime.subscribe({ operationId: seed.target.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const created = nextEventOfType(iterator, 'asset.created')
		await caller.assetCopy.copy({
			operationId: seed.target.id,
			organizationId: seed.org.id,
			sourceOperationId: seed.source.id,
			assetIds: [seed.vsav1.id],
		})
		const event = await created
		await iterator.return?.()
		expect(event).toMatchObject({ name: 'VSAV 1', operationId: seed.target.id })
	})
})
