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

describe('poiTypeTemplate + poiType routers (template/copy)', () => {
	it("a template created on an Organization is copied into a new Operation's own POI Types", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Zone de tri',
			icon: 'Flag',
			color: '#a855f7',
		})

		const operation = await caller.operation.create({
			name: 'POI Template Copy Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.poiType.list({ operationId: operation.id })
		const copy = types.find((t) => t.name === 'Zone de tri')
		expect(copy).toBeDefined()
		expect(copy?.id).not.toBe(template.id)
		expect(copy?.icon).toBe('Flag')
		expect(copy?.color).toBe('#a855f7')
	})

	it("editing/deleting a template afterward doesn't change an Operation's already-copied POI Type", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Point d’eau',
			icon: 'Droplet',
			color: '#0ea5e9',
		})
		const operation = await caller.operation.create({
			name: 'POI Template Independence Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await caller.poiTypeTemplate.update({ id: template.id, color: '#000000' })
		await caller.poiTypeTemplate.delete({ id: template.id })

		const types = await caller.poiType.list({ operationId: operation.id })
		const copy = types.find((t) => t.name === 'Point d’eau')
		expect(copy).toBeDefined()
		expect(copy?.color).toBe('#0ea5e9')
	})

	it('poiTypeTemplate CRUD rejects a non-Editor of the Organization (FORBIDDEN)', async () => {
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
			createCaller(memberCtx).poiTypeTemplate.create({
				organizationId: org.id,
				name: 'Should Not Exist',
				icon: 'Flag',
				color: '#000000',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('poiType CRUD rejects a Member (Operation-Role gate, FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'PoiType Auth Test Op',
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
			createCaller(memberCtx).poiType.create({
				operationId: operation.id,
				name: 'Should Not Exist',
				icon: 'Flag',
				color: '#000000',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('POI Type catalog ordering', () => {
	it('provisions the default templates in their written order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const templates = await createCaller(ctx).poiTypeTemplate.list({ organizationId: org.id })
		// The order DEFAULT_POI_TYPE_TEMPLATES is written in — a bulk insert loses it
		// unless it is materialised.
		expect(templates.map((template) => template.position)).toEqual(
			templates.map((_, index) => index),
		)
		expect(templates.length).toBeGreaterThan(1)
	})

	it('reorders a catalog with one write and returns it sorted', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.poiTypeTemplate.list({ organizationId: org.id })
		const reversed = [...before].reverse().map((template) => template.id)

		const returned = await caller.poiTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed,
		})
		expect(returned.map((template) => template.id)).toEqual(reversed)
		expect(returned.map((template) => template.position)).toEqual(returned.map((_, i) => i))

		// Survives a reload — the order is data, not view state.
		const reloaded = await caller.poiTypeTemplate.list({ organizationId: org.id })
		expect(reloaded.map((template) => template.id)).toEqual(reversed)
	})

	it('rejects a list that is not exactly the scope’s own set', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const templates = await caller.poiTypeTemplate.list({ organizationId: org.id })

		// Incomplete.
		await expect(
			caller.poiTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [templates[0]?.id ?? ''],
			}),
		).rejects.toThrow(/missing-id/)

		// Carrying an id from outside the scope.
		await expect(
			caller.poiTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [...templates.map((template) => template.id), crypto.randomUUID()],
			}),
		).rejects.toThrow(/unknown-id/)
	})

	it('snapshots the catalog order into a new Operation, leaving existing ones alone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.poiTypeTemplate.list({ organizationId: org.id })
		const earlyOperation = await caller.operation.create({
			name: 'Before Reorder Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const earlyTypes = await caller.poiType.list({ operationId: earlyOperation.id })
		expect(earlyTypes.map((type) => type.name)).toEqual(before.map((template) => template.name))

		const reversed = [...before].reverse()
		await caller.poiTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed.map((template) => template.id),
		})

		const lateOperation = await caller.operation.create({
			name: 'After Reorder Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const lateTypes = await caller.poiType.list({ operationId: lateOperation.id })
		expect(lateTypes.map((type) => type.name)).toEqual(reversed.map((template) => template.name))

		// The Operation created before the reorder is untouched — the snapshot is a
		// copy, not a live binding (CONTEXT.md, "Type inheritance").
		const earlyAgain = await caller.poiType.list({ operationId: earlyOperation.id })
		expect(earlyAgain.map((type) => type.name)).toEqual(before.map((template) => template.name))
	})

	it('reorders an Operation’s own copy independently of its source catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Operation Copy Order Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.poiType.list({ operationId: operation.id })
		const reversed = [...types].reverse().map((type) => type.id)
		await caller.poiType.reorder({ operationId: operation.id, orderedIds: reversed })

		expect(
			(await caller.poiType.list({ operationId: operation.id })).map((type) => type.id),
		).toEqual(reversed)
		// The Organization catalog it was copied from is unchanged.
		const templates = await caller.poiTypeTemplate.list({ organizationId: org.id })
		expect(templates.map((template) => template.position)).toEqual(templates.map((_, i) => i))
	})

	it('appends a newly created type at the end of the catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const created = await caller.poiTypeTemplate.create({
			organizationId: org.id,
			name: 'Nouveau type',
			icon: 'MapPin',
			color: '#000000',
		})

		const templates = await caller.poiTypeTemplate.list({ organizationId: org.id })
		expect(templates.at(-1)?.id).toBe(created.id)
	})
})
