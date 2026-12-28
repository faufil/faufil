import { and, authMembers, db, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('assetTypeTemplate + assetType routers (template/copy)', () => {
	it("a template created on an Organization is copied into a new Operation's own Asset Types", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.assetTypeTemplate.create({
			organizationId: org.id,
			name: 'Bateau-pompe',
			profile: 'nautical',
			icon: 'Ship',
		})

		const operation = await caller.operation.create({
			name: 'Template Copy Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.assetType.list({ operationId: operation.id })
		const copy = types.find((t) => t.name === 'Bateau-pompe')
		expect(copy).toBeDefined()
		expect(copy?.id).not.toBe(template.id)
		expect(copy?.profile).toBe('nautical')
		expect(copy?.icon).toBe('Ship')
	})

	it("editing/deleting a template afterward doesn't change an Operation's already-copied Asset Type", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.assetTypeTemplate.create({
			organizationId: org.id,
			name: 'Quad',
			profile: 'vehicle',
			icon: 'Car',
		})
		const operation = await caller.operation.create({
			name: 'Template Independence Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await caller.assetTypeTemplate.update({ id: template.id, name: 'Quad renommé' })
		await caller.assetTypeTemplate.delete({ id: template.id })

		const types = await caller.assetType.list({ operationId: operation.id })
		expect(types.find((t) => t.name === 'Quad')).toBeDefined()
		expect(types.find((t) => t.name === 'Quad renommé')).toBeUndefined()
	})

	it('assetTypeTemplate CRUD rejects a non-Editor of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await expect(
			createCaller(memberCtx).assetTypeTemplate.create({
				organizationId: org.id,
				name: 'Should Not Exist',
				profile: 'vehicle',
				icon: 'Car',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('assetType CRUD rejects a Member (Operation-Role gate, FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'AssetType Auth Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).assetType.create({
				operationId: operation.id,
				name: 'Should Not Exist',
				profile: 'vehicle',
				icon: 'Car',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The read-scoping floor: `assetTypeTemplate.list` used to be
	// readable by any logged-in caller who merely knew an organizationId, and
	// `assetType.list` by any caller who knew an operationId — neither required
	// a relationship to the Organization/Operation.
	it('assetTypeTemplate.list and assetType.list reject a caller with no relationship at all', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const operation = await createCaller(ownerCtx).operation.create({
			name: 'AssetType Read Authz Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const stranger = createCaller(strangerCtx)
		await expect(stranger.assetTypeTemplate.list({ organizationId: org.id })).rejects.toMatchObject(
			{ code: 'FORBIDDEN' },
		)
		await expect(stranger.assetType.list({ operationId: operation.id })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('Asset Type catalog ordering', () => {
	it('provisions the default templates in their written order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const templates = await createCaller(ctx).assetTypeTemplate.list({ organizationId: org.id })
		expect(templates.map((template) => template.position)).toEqual(
			templates.map((_, index) => index),
		)
		expect(templates.length).toBeGreaterThan(1)
	})

	it('reorders a catalog with one write and returns it sorted, surviving a reload', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.assetTypeTemplate.list({ organizationId: org.id })
		const reversed = [...before].reverse().map((template) => template.id)

		const returned = await caller.assetTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed,
		})
		expect(returned.map((template) => template.id)).toEqual(reversed)
		expect(returned.map((template) => template.position)).toEqual(returned.map((_, i) => i))

		const reloaded = await caller.assetTypeTemplate.list({ organizationId: org.id })
		expect(reloaded.map((template) => template.id)).toEqual(reversed)
	})

	it('rejects a list that is not exactly the scope’s own set', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const templates = await caller.assetTypeTemplate.list({ organizationId: org.id })

		await expect(
			caller.assetTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [templates[0]?.id ?? ''],
			}),
		).rejects.toThrow(/missing-id/)

		await expect(
			caller.assetTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [...templates.map((template) => template.id), crypto.randomUUID()],
			}),
		).rejects.toThrow(/unknown-id/)
	})

	it('snapshots the catalog order into a new Operation, leaving existing ones alone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.assetTypeTemplate.list({ organizationId: org.id })
		const earlyOperation = await caller.operation.create({
			name: 'Asset Order Before Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const earlyTypes = await caller.assetType.list({ operationId: earlyOperation.id })
		expect(earlyTypes.map((type) => type.name)).toEqual(before.map((template) => template.name))

		const reversed = [...before].reverse()
		await caller.assetTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed.map((template) => template.id),
		})

		const lateOperation = await caller.operation.create({
			name: 'Asset Order After Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		expect(
			(await caller.assetType.list({ operationId: lateOperation.id })).map((type) => type.name),
		).toEqual(reversed.map((template) => template.name))

		// The Operation created before the reorder is untouched — a copy, not a binding.
		expect(
			(await caller.assetType.list({ operationId: earlyOperation.id })).map((type) => type.name),
		).toEqual(before.map((template) => template.name))
	})

	it('reorders an Operation’s own copy independently of its source catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Asset Copy Order Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.assetType.list({ operationId: operation.id })
		const reversed = [...types].reverse().map((type) => type.id)
		await caller.assetType.reorder({ operationId: operation.id, orderedIds: reversed })

		expect(
			(await caller.assetType.list({ operationId: operation.id })).map((type) => type.id),
		).toEqual(reversed)
		const templates = await caller.assetTypeTemplate.list({ organizationId: org.id })
		expect(templates.map((template) => template.position)).toEqual(templates.map((_, i) => i))
	})

	it('appends a newly created type at the end of the catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const created = await caller.assetTypeTemplate.create({
			organizationId: org.id,
			name: 'Nouveau type de Moyen',
			profile: 'vehicle',
			icon: 'Truck',
		})

		const templates = await caller.assetTypeTemplate.list({ organizationId: org.id })
		expect(templates.at(-1)?.id).toBe(created.id)
	})
})
