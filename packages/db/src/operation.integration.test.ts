import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import { operationOrganizations, operations, organizations } from './schema'

async function createOrganization() {
	const email = `operation-schema-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Operation Test User' },
	})
	const authOrg = await auth.api.createOrganization({
		body: { name: 'Op Org', slug: crypto.randomUUID(), userId: signUpResult.user.id },
	})
	if (!authOrg) throw new Error('createOrganization returned null')

	const id = generateId()
	await db.insert(organizations).values({
		id,
		betterAuthOrganizationId: authOrg.id,
		name: 'Op Org',
		tag: `OP-${crypto.randomUUID()}`,
	})
	return id
}

describe('operations table', () => {
	it('round-trips all columns on insert, defaulting status to PREPARING', async () => {
		const orgId = await createOrganization()
		const id = generateId()

		await db.insert(operations).values({
			id,
			name: 'Pride Lyon 11/07/2026',
			owningOrganizationId: orgId,
			type: 'REAL',
		})

		const [row] = await db.select().from(operations).where(eq(operations.id, id))
		expect(row?.name).toBe('Pride Lyon 11/07/2026')
		expect(row?.status).toBe('PREPARING')
		expect(row?.type).toBe('REAL')
		expect(row?.owningOrganizationId).toBe(orgId)
	})

	it('rejects an invalid status value', async () => {
		const orgId = await createOrganization()
		await expect(
			db.insert(operations).values({
				id: generateId(),
				name: 'Invalid Status Op',
				owningOrganizationId: orgId,
				type: 'REAL',
				status: 'ARCHIVED' as 'PREPARING' | 'ACTIVE' | 'CLOSED',
			}),
		).rejects.toThrow()
	})

	it('rejects an invalid type value', async () => {
		const orgId = await createOrganization()
		await expect(
			db.insert(operations).values({
				id: generateId(),
				name: 'Invalid Type Op',
				owningOrganizationId: orgId,
				type: 'DRILL' as 'REAL' | 'TRAINING',
			}),
		).rejects.toThrow()
	})

	it('nulls owningOrganizationId when the owning Organization is hard-deleted (read-only state, not row loss)', async () => {
		const orgId = await createOrganization()
		const id = generateId()
		await db.insert(operations).values({
			id,
			name: 'Owner Dissolved Op',
			owningOrganizationId: orgId,
			type: 'REAL',
		})

		await db.delete(organizations).where(eq(organizations.id, orgId))

		const [row] = await db.select().from(operations).where(eq(operations.id, id))
		expect(row).toBeDefined()
		expect(row?.owningOrganizationId).toBeNull()
	})

	it('defaults the four Périmètre columns to null, then round-trips explicit values', async () => {
		const orgId = await createOrganization()
		const id = generateId()

		await db.insert(operations).values({
			id,
			name: 'Perimeter Schema Test Op',
			owningOrganizationId: orgId,
			type: 'REAL',
		})
		const [created] = await db.select().from(operations).where(eq(operations.id, id))
		expect(created?.perimeterWest).toBeNull()
		expect(created?.perimeterSouth).toBeNull()
		expect(created?.perimeterEast).toBeNull()
		expect(created?.perimeterNorth).toBeNull()

		await db
			.update(operations)
			.set({
				perimeterWest: 4.5,
				perimeterSouth: 45.5,
				perimeterEast: 5.0,
				perimeterNorth: 46.0,
			})
			.where(eq(operations.id, id))
		const [withPerimeter] = await db.select().from(operations).where(eq(operations.id, id))
		expect(withPerimeter?.perimeterWest).toBe(4.5)
		expect(withPerimeter?.perimeterSouth).toBe(45.5)
		expect(withPerimeter?.perimeterEast).toBe(5.0)
		expect(withPerimeter?.perimeterNorth).toBe(46.0)
	})

	it('updates updated_at on write while leaving created_at unchanged', async () => {
		const orgId = await createOrganization()
		const id = generateId()
		await db.insert(operations).values({
			id,
			name: 'Trigger Test Op',
			owningOrganizationId: orgId,
			type: 'REAL',
		})
		const [before] = await db.select().from(operations).where(eq(operations.id, id))

		await new Promise((resolve) => setTimeout(resolve, 10))
		await db.update(operations).set({ status: 'ACTIVE' }).where(eq(operations.id, id))
		const [after] = await db.select().from(operations).where(eq(operations.id, id))

		expect(after?.createdAt).toEqual(before?.createdAt)
		expect(after?.updatedAt.getTime()).toBeGreaterThan(before?.updatedAt.getTime() ?? 0)
	})
})

describe('operation_organizations (participating Organizations)', () => {
	it('links an Operation to multiple participating Organizations, owner included', async () => {
		const owningOrgId = await createOrganization()
		const invitedOrgId = await createOrganization()
		const operationId = generateId()

		await db.insert(operations).values({
			id: operationId,
			name: 'Multi-org Op',
			owningOrganizationId: owningOrgId,
			type: 'REAL',
		})
		await db.insert(operationOrganizations).values([
			{ id: generateId(), operationId, organizationId: owningOrgId },
			{ id: generateId(), operationId, organizationId: invitedOrgId },
		])

		const rows = await db
			.select()
			.from(operationOrganizations)
			.where(eq(operationOrganizations.operationId, operationId))

		expect(rows).toHaveLength(2)
		expect(rows.map((r) => r.organizationId).sort()).toEqual([owningOrgId, invitedOrgId].sort())
	})

	it('rejects a duplicate (operation, organization) pair', async () => {
		const orgId = await createOrganization()
		const operationId = generateId()
		await db.insert(operations).values({
			id: operationId,
			name: 'Dup Pair Op',
			owningOrganizationId: orgId,
			type: 'REAL',
		})
		await db
			.insert(operationOrganizations)
			.values({ id: generateId(), operationId, organizationId: orgId })

		await expect(
			db
				.insert(operationOrganizations)
				.values({ id: generateId(), operationId, organizationId: orgId }),
		).rejects.toThrow()
	})
})

afterAll(async () => {
	await pool.end()
})
