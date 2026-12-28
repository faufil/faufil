import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import {
	assetStatusDefinitions,
	assetTypes,
	assets,
	logEntries,
	operations,
	organizations,
	positions,
	users,
	zoneStatusChanges,
	zoneTypes,
	zones,
} from './schema'

// The schema half of self-service account deletion. The rule is
// "keep the rows, drop the identifier", which the schema actively contradicted:
// every FK to `users` cascaded (so the history vanished instead of being
// anonymized), `positions`' CHECK made the anonymized state unrepresentable, and
// `zone_status_changes` had no `onDelete` at all, so the delete failed outright.
// These tests exercise a real `DELETE FROM users` and assert what survives.

async function createUser(name = 'Deletion Test User') {
	const email = `deletion-schema-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name },
	})
	return signUpResult.user.id
}

async function createOperation() {
	const userId = await createUser('Operation Owner')
	const authOrg = await auth.api.createOrganization({
		body: { name: 'Deletion Org', slug: crypto.randomUUID(), userId },
	})
	if (!authOrg) throw new Error('createOrganization returned null')

	const organizationId = generateId()
	await db.insert(organizations).values({
		id: organizationId,
		betterAuthOrganizationId: authOrg.id,
		name: 'Deletion Org',
		tag: `DL-${crypto.randomUUID()}`,
	})

	const operationId = generateId()
	await db.insert(operations).values({
		id: operationId,
		name: 'Deletion Test Op',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	return { operationId, organizationId }
}

async function createAsset(operationId: string, organizationId: string) {
	const statusId = generateId()
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'Disponible', color: '#00ff00' })

	const assetTypeId = generateId()
	await db
		.insert(assetTypes)
		.values({ id: assetTypeId, operationId, name: 'Véhicule', profile: 'vehicle', icon: 'Car' })

	const assetId = generateId()
	await db
		.insert(assets)
		.values({ id: assetId, operationId, organizationId, name: 'VL 1', assetTypeId, statusId })
	return assetId
}

afterAll(async () => {
	await pool.end()
})

describe('positions source CHECK', () => {
	it('accepts a fully anonymized row: neither User nor Tracker', async () => {
		const { operationId, organizationId } = await createOperation()
		const assetId = await createAsset(operationId, organizationId)
		const id = generateId()
		const capturedAt = new Date()

		await db.insert(positions).values({
			id,
			operationId,
			assetId,
			userId: null,
			trackerId: null,
			lat: 48.85,
			lon: 2.35,
			accuracy: 5,
			capturedAt,
			receivedAt: new Date(),
		})

		const [row] = await db.select().from(positions).where(eq(positions.id, id))
		expect(row?.userId).toBeNull()
		expect(row?.trackerId).toBeNull()
	})

	// The constraint's real job, which survives the relaxation: a reading has one
	// source or none, never two competing ones.
	it('still rejects a row carrying both a User and a Tracker', async () => {
		const { operationId, organizationId } = await createOperation()
		const assetId = await createAsset(operationId, organizationId)
		const userId = await createUser()

		await expect(
			db.insert(positions).values({
				id: generateId(),
				operationId,
				assetId,
				userId,
				// Any non-null uuid trips the CHECK before the FK is even considered.
				trackerId: generateId(),
				lat: 48.85,
				lon: 2.35,
				accuracy: 5,
				capturedAt: new Date(),
				receivedAt: new Date(),
			}),
		).rejects.toThrow()
	})
})

describe('deleting a User keeps their operational history (decisions 1-3)', () => {
	it('anonymizes positions instead of erasing them', async () => {
		const { operationId, organizationId } = await createOperation()
		const assetId = await createAsset(operationId, organizationId)
		const userId = await createUser()
		const id = generateId()

		await db.insert(positions).values({
			id,
			operationId,
			assetId,
			userId,
			lat: 48.85,
			lon: 2.35,
			accuracy: 5,
			capturedAt: new Date(),
			receivedAt: new Date(),
		})

		await db.delete(users).where(eq(users.id, userId))

		const [row] = await db.select().from(positions).where(eq(positions.id, id))
		// The row survives — cascade used to take it with the User — and keeps the
		// track. Only the person is gone.
		expect(row).toBeDefined()
		expect(row?.userId).toBeNull()
		expect(row?.lat).toBeCloseTo(48.85)
		expect(row?.assetId).toBe(assetId)
	})

	it('anonymizes a `system` Journal entry, keeping its content', async () => {
		const { operationId } = await createOperation()
		const userId = await createUser()
		const id = generateId()

		await db.insert(logEntries).values({
			id,
			operationId,
			authorId: userId,
			kind: 'system',
			content: 'Moyen VL 1 créé',
			visibility: 'OPERATION',
			code: 'ASSET_CREATED',
			level: '1',
		})

		await db.delete(users).where(eq(users.id, userId))

		const [row] = await db.select().from(logEntries).where(eq(logEntries.id, id))
		expect(row?.authorId).toBeNull()
		expect(row?.content).toBe('Moyen VL 1 créé')
		// `system` entries never carry a name snapshot — their null authorId *is*
		// the anonymization.
		expect(row?.authorLabel).toBeNull()
	})

	it('keeps a `manual` narrative attributed to its author by name', async () => {
		const { operationId } = await createOperation()
		const userId = await createUser('Jean Dupont')
		const id = generateId()

		await db.insert(logEntries).values({
			id,
			operationId,
			authorId: userId,
			authorLabel: 'Jean Dupont',
			kind: 'manual',
			content: '14:32 — renforts envoyés au nord',
			visibility: 'OPERATION',
		})

		await db.delete(users).where(eq(users.id, userId))

		const [row] = await db.select().from(logEntries).where(eq(logEntries.id, id))
		// A deliberate human narrative stays nominative
		// indefinitely. The FK goes null, the snapshot is what carries the name on.
		expect(row?.authorId).toBeNull()
		expect(row?.authorLabel).toBe('Jean Dupont')
		expect(row?.content).toBe('14:32 — renforts envoyés au nord')
	})

	// The FK that had no `onDelete` at all: NO ACTION made the delete fail outright
	// for anyone who had ever raised or lifted a Zone.
	it('no longer fails when the User changed a Zone status', async () => {
		const { operationId } = await createOperation()
		const userId = await createUser()

		const zoneTypeId = generateId()
		await db.insert(zoneTypes).values({
			id: zoneTypeId,
			operationId,
			name: 'Zone interdite',
			strokeColor: '#ff0000',
		})
		const zoneId = generateId()
		await db.insert(zones).values({
			id: zoneId,
			operationId,
			zoneTypeId,
			name: 'Secteur Nord',
			type: 'interdite',
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[2.35, 48.85],
						[2.36, 48.85],
						[2.36, 48.86],
						[2.35, 48.85],
					],
				],
			},
		})
		const changeId = generateId()
		await db
			.insert(zoneStatusChanges)
			.values({ id: changeId, zoneId, status: 'actif', changedByUserId: userId })

		await expect(db.delete(users).where(eq(users.id, userId))).resolves.not.toThrow()

		const [row] = await db
			.select()
			.from(zoneStatusChanges)
			.where(eq(zoneStatusChanges.id, changeId))
		expect(row).toBeDefined()
		expect(row?.changedByUserId).toBeNull()
	})
})
