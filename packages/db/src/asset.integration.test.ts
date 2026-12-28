import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import {
	assetStatusDefinitions,
	assetStatusTemplates,
	assetTypes,
	assets,
	operations,
	organizations,
	teams,
} from './schema'

async function createOrganization() {
	const email = `asset-schema-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Asset Test User' },
	})
	const authOrg = await auth.api.createOrganization({
		body: { name: 'Asset Org', slug: crypto.randomUUID(), userId: signUpResult.user.id },
	})
	if (!authOrg) throw new Error('createOrganization returned null')

	const id = generateId()
	await db.insert(organizations).values({
		id,
		betterAuthOrganizationId: authOrg.id,
		name: 'Asset Org',
		tag: `AS-${crypto.randomUUID()}`,
	})
	return id
}

async function createOperation(organizationId: string) {
	const id = generateId()
	await db
		.insert(operations)
		.values({ id, name: 'Asset Test Op', owningOrganizationId: organizationId, type: 'REAL' })
	return id
}

async function createStatus(operationId: string, overrides: { isReserved?: boolean } = {}) {
	const id = generateId()
	await db.insert(assetStatusDefinitions).values({
		id,
		operationId,
		label: 'active',
		color: '#00ff00',
		isReserved: overrides.isReserved ?? false,
	})
	return id
}

async function createAssetType(operationId: string) {
	const id = generateId()
	await db.insert(assetTypes).values({
		id,
		operationId,
		name: 'Véhicule',
		profile: 'vehicle',
		icon: 'Car',
	})
	return id
}

describe('teams table', () => {
	it('round-trips, immutably attached to an Organization and an Operation', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const id = generateId()

		await db.insert(teams).values({ id, name: 'Alpha Team', operationId, organizationId: orgId })

		const [row] = await db.select().from(teams).where(eq(teams.id, id))
		expect(row?.name).toBe('Alpha Team')
		expect(row?.operationId).toBe(operationId)
		expect(row?.organizationId).toBe(orgId)
	})

	it('cascade-deletes when its Operation is deleted', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const id = generateId()
		await db.insert(teams).values({ id, name: 'Doomed Team', operationId, organizationId: orgId })

		await db.delete(operations).where(eq(operations.id, operationId))

		const rows = await db.select().from(teams).where(eq(teams.id, id))
		expect(rows).toHaveLength(0)
	})
})

describe('asset_status_definitions table', () => {
	it('round-trips including the reserved flag', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const id = generateId()

		await db.insert(assetStatusDefinitions).values({
			id,
			operationId,
			label: 'offline',
			color: '#ff0000',
			isReserved: true,
		})

		const [row] = await db
			.select()
			.from(assetStatusDefinitions)
			.where(eq(assetStatusDefinitions.id, id))
		expect(row?.label).toBe('offline')
		expect(row?.isReserved).toBe(true)
	})

	it('defaults isReserved to false', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const statusId = await createStatus(operationId)

		const [row] = await db
			.select()
			.from(assetStatusDefinitions)
			.where(eq(assetStatusDefinitions.id, statusId))
		expect(row?.isReserved).toBe(false)
	})
})

describe('asset_status_templates table', () => {
	it('round-trips a customized (non-null label) template', async () => {
		const orgId = await createOrganization()
		const id = generateId()

		await db.insert(assetStatusTemplates).values({
			id,
			organizationId: orgId,
			code: 'out_of_service',
			label: 'Hors service',
			color: '#ef4444',
			isReserved: true,
		})

		const [row] = await db
			.select()
			.from(assetStatusTemplates)
			.where(eq(assetStatusTemplates.id, id))
		expect(row?.code).toBe('out_of_service')
		expect(row?.label).toBe('Hors service')
		expect(row?.color).toBe('#ef4444')
		expect(row?.isReserved).toBe(true)
	})

	it('allows a null label ("not customized"), and defaults isReserved to false', async () => {
		const orgId = await createOrganization()
		const id = generateId()

		await db.insert(assetStatusTemplates).values({
			id,
			organizationId: orgId,
			code: 'available',
			label: null,
			color: '#22c55e',
		})

		const [row] = await db
			.select()
			.from(assetStatusTemplates)
			.where(eq(assetStatusTemplates.id, id))
		expect(row?.label).toBeNull()
		expect(row?.isReserved).toBe(false)
	})

	it('enforces one row per (organization, code) — a duplicate code is rejected', async () => {
		const orgId = await createOrganization()
		await db.insert(assetStatusTemplates).values({
			id: generateId(),
			organizationId: orgId,
			code: 'active',
			label: 'Actif',
			color: '#f97316',
		})

		await expect(
			db.insert(assetStatusTemplates).values({
				id: generateId(),
				organizationId: orgId,
				code: 'active',
				label: 'Actif (dup)',
				color: '#f97316',
			}),
		).rejects.toThrow()
	})

	it('lets two different Organizations each carry the same code', async () => {
		const orgA = await createOrganization()
		const orgB = await createOrganization()
		const shared = {
			code: 'en_route' as const,
			label: 'En route',
			color: '#3b82f6',
			isReserved: false,
		}

		await db
			.insert(assetStatusTemplates)
			.values({ id: generateId(), organizationId: orgA, ...shared })
		await db
			.insert(assetStatusTemplates)
			.values({ id: generateId(), organizationId: orgB, ...shared })

		const rows = await db
			.select()
			.from(assetStatusTemplates)
			.where(eq(assetStatusTemplates.code, 'en_route'))
		expect(rows.length).toBeGreaterThanOrEqual(2)
	})

	it('cascade-deletes when its Organization is deleted', async () => {
		const orgId = await createOrganization()
		const id = generateId()
		await db.insert(assetStatusTemplates).values({
			id,
			organizationId: orgId,
			code: 'unavailable',
			label: 'Indisponible',
			color: '#9ca3af',
		})

		await db.delete(organizations).where(eq(organizations.id, orgId))

		const rows = await db.select().from(assetStatusTemplates).where(eq(assetStatusTemplates.id, id))
		expect(rows).toHaveLength(0)
	})
})

describe('assets table', () => {
	it('round-trips, immutably attached to an Organization and an Operation, with an optional Team', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const statusId = await createStatus(operationId)
		const assetTypeId = await createAssetType(operationId)
		const teamId = generateId()
		await db
			.insert(teams)
			.values({ id: teamId, name: 'Crew Team', operationId, organizationId: orgId })

		const id = generateId()
		await db.insert(assets).values({
			id,
			name: 'Ambulance 3',
			assetTypeId,
			organizationId: orgId,
			operationId,
			teamId,
			statusId,
		})

		const [row] = await db.select().from(assets).where(eq(assets.id, id))
		expect(row?.name).toBe('Ambulance 3')
		expect(row?.assetTypeId).toBe(assetTypeId)
		expect(row?.teamId).toBe(teamId)
		expect(row?.statusId).toBe(statusId)
	})

	it('allows a null Team (0..1 attachment)', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const statusId = await createStatus(operationId)
		const assetTypeId = await createAssetType(operationId)

		const id = generateId()
		await db.insert(assets).values({
			id,
			name: 'Drone 1',
			assetTypeId,
			organizationId: orgId,
			operationId,
			statusId,
		})

		const [row] = await db.select().from(assets).where(eq(assets.id, id))
		expect(row?.teamId).toBeNull()
	})

	it('nulls teamId when its Team is deleted (cosmetic attachment, no structural weight)', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const statusId = await createStatus(operationId)
		const assetTypeId = await createAssetType(operationId)
		const teamId = generateId()
		await db
			.insert(teams)
			.values({ id: teamId, name: 'Ephemeral Team', operationId, organizationId: orgId })

		const id = generateId()
		await db.insert(assets).values({
			id,
			name: 'Foot Patrol Pair',
			assetTypeId,
			organizationId: orgId,
			operationId,
			teamId,
			statusId,
		})

		await db.delete(teams).where(eq(teams.id, teamId))

		const [row] = await db.select().from(assets).where(eq(assets.id, id))
		expect(row).toBeDefined()
		expect(row?.teamId).toBeNull()
	})

	it('rejects a status from a different Operation than the Asset (referential integrity check via FK only, not cross-table)', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		await createStatus(operationId)
		const assetTypeId = await createAssetType(operationId)

		await expect(
			db.insert(assets).values({
				id: generateId(),
				name: 'Bad Status Asset',
				assetTypeId,
				organizationId: orgId,
				operationId,
				statusId: generateId(),
			}),
		).rejects.toThrow()
	})

	it('cascade-deletes when its Operation is deleted', async () => {
		const orgId = await createOrganization()
		const operationId = await createOperation(orgId)
		const statusId = await createStatus(operationId)
		const assetTypeId = await createAssetType(operationId)
		const id = generateId()
		await db.insert(assets).values({
			id,
			name: 'Doomed Asset',
			assetTypeId,
			organizationId: orgId,
			operationId,
			statusId,
		})

		await db.delete(operations).where(eq(operations.id, operationId))

		const rows = await db.select().from(assets).where(eq(assets.id, id))
		expect(rows).toHaveLength(0)
	})
})

afterAll(async () => {
	await pool.end()
})
