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

describe('zoneTypeTemplate + zoneType routers (template/copy)', () => {
	it("a template created on an Organization is copied into a new Operation's own Zone Types", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Zone interdite',
			strokeColor: '#ef4444',
			strokeStyle: 'dashed',
			strokeWidth: 3,
			fillColor: '#fecaca',
		})

		const operation = await caller.operation.create({
			name: 'Zone Type Template Copy Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.zoneType.list({ operationId: operation.id })
		const copy = types.find((t) => t.name === 'Zone interdite')
		expect(copy).toBeDefined()
		expect(copy?.id).not.toBe(template.id)
		expect(copy?.strokeColor).toBe('#ef4444')
		expect(copy?.strokeStyle).toBe('dashed')
		expect(copy?.strokeWidth).toBe(3)
		expect(copy?.fillColor).toBe('#fecaca')
	})

	it("editing/deleting a template afterward doesn't change an Operation's already-copied Zone Type", async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const template = await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Zone information',
			strokeColor: '#3b82f6',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})
		const operation = await caller.operation.create({
			name: 'Zone Type Template Independence Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		await caller.zoneTypeTemplate.update({ id: template.id, strokeColor: '#000000' })
		await caller.zoneTypeTemplate.delete({ id: template.id })

		const types = await caller.zoneType.list({ operationId: operation.id })
		const copy = types.find((t) => t.name === 'Zone information')
		expect(copy).toBeDefined()
		expect(copy?.strokeColor).toBe('#3b82f6')
	})

	it('zoneTypeTemplate CRUD rejects a non-Editor of the Organization (FORBIDDEN)', async () => {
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
			createCaller(memberCtx).zoneTypeTemplate.create({
				organizationId: org.id,
				name: 'Should Not Exist',
				strokeColor: '#000000',
				strokeStyle: 'solid',
				strokeWidth: 2,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('zoneType CRUD rejects a Member (Operation-Role gate, FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'ZoneType Auth Test Op',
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
			createCaller(memberCtx).zoneType.create({
				operationId: operation.id,
				name: 'Should Not Exist',
				strokeColor: '#000000',
				strokeStyle: 'solid',
				strokeWidth: 2,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('Zone Type catalog ordering', () => {
	it('provisions the default templates in their written order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const templates = await createCaller(ctx).zoneTypeTemplate.list({ organizationId: org.id })
		expect(templates.map((template) => template.position)).toEqual(
			templates.map((_, index) => index),
		)
		expect(templates.length).toBeGreaterThan(1)
	})

	it('reorders a catalog with one write and returns it sorted, surviving a reload', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		const reversed = [...before].reverse().map((template) => template.id)

		const returned = await caller.zoneTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed,
		})
		expect(returned.map((template) => template.id)).toEqual(reversed)
		expect(returned.map((template) => template.position)).toEqual(returned.map((_, i) => i))

		const reloaded = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		expect(reloaded.map((template) => template.id)).toEqual(reversed)
	})

	it('rejects a list that is not exactly the scope’s own set', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const templates = await caller.zoneTypeTemplate.list({ organizationId: org.id })

		await expect(
			caller.zoneTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [templates[0]?.id ?? ''],
			}),
		).rejects.toThrow(/missing-id/)

		await expect(
			caller.zoneTypeTemplate.reorder({
				organizationId: org.id,
				orderedIds: [...templates.map((template) => template.id), crypto.randomUUID()],
			}),
		).rejects.toThrow(/unknown-id/)
	})

	it('snapshots the catalog order into a new Operation, leaving existing ones alone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const before = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		const earlyOperation = await caller.operation.create({
			name: 'Zone Order Before Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		expect(
			(await caller.zoneType.list({ operationId: earlyOperation.id })).map((type) => type.name),
		).toEqual(before.map((template) => template.name))

		const reversed = [...before].reverse()
		await caller.zoneTypeTemplate.reorder({
			organizationId: org.id,
			orderedIds: reversed.map((template) => template.id),
		})

		const lateOperation = await caller.operation.create({
			name: 'Zone Order After Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		expect(
			(await caller.zoneType.list({ operationId: lateOperation.id })).map((type) => type.name),
		).toEqual(reversed.map((template) => template.name))

		expect(
			(await caller.zoneType.list({ operationId: earlyOperation.id })).map((type) => type.name),
		).toEqual(before.map((template) => template.name))
	})

	it('reorders an Operation’s own copy independently of its source catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Zone Copy Order Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const types = await caller.zoneType.list({ operationId: operation.id })
		const reversed = [...types].reverse().map((type) => type.id)
		await caller.zoneType.reorder({ operationId: operation.id, orderedIds: reversed })

		expect(
			(await caller.zoneType.list({ operationId: operation.id })).map((type) => type.id),
		).toEqual(reversed)
		const templates = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		expect(templates.map((template) => template.position)).toEqual(templates.map((_, i) => i))
	})

	it('appends a newly created type at the end of the catalog', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const created = await caller.zoneTypeTemplate.create({
			organizationId: org.id,
			name: 'Nouveau type de Zone',
			strokeColor: '#ff0000',
			strokeStyle: 'solid',
			strokeWidth: 2,
		})

		const templates = await caller.zoneTypeTemplate.list({ organizationId: org.id })
		expect(templates.at(-1)?.id).toBe(created.id)
	})
})
