import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createOperationWithAsset,
	createOrganizationFor,
	createUser,
	deleteAccount,
} from './account-deletion-fixtures'
import { db, pool } from './db'
import { assets, assignments, logEntries } from './schema'

afterAll(async () => {
	await pool.end()
})

// A temporary Moyen is named after its person: the name goes with the account.
async function addTemporaryAsset(operationId: string, assetId: string, name: string) {
	const [model] = await db.select().from(assets).where(eq(assets.id, assetId))
	if (!model) throw new Error('model asset missing')
	const id = generateId()
	await db.insert(assets).values({
		id,
		operationId,
		organizationId: model.organizationId,
		name,
		assetTypeId: model.assetTypeId,
		statusId: model.statusId,
		temporary: true,
	})
	return id
}

async function assetName(assetId: string) {
	const [row] = await db.select({ name: assets.name }).from(assets).where(eq(assets.id, assetId))
	return row?.name
}

describe('temporary Moyens on account deletion', () => {
	it('renames the temporary Moyen of an open Operation and its system Journal entries', async () => {
		const user = await createUser('Jeanne Leroy')
		const { organizationId } = await createOrganizationFor(user.userId)
		const { operationId, assetId } = await createOperationWithAsset(organizationId)
		const temporaryId = await addTemporaryAsset(operationId, assetId, 'Jeanne Leroy')
		await db
			.insert(assignments)
			.values({ id: generateId(), operationId, userId: user.userId, assetId: temporaryId })
		const systemId = generateId()
		const manualId = generateId()
		await db.insert(logEntries).values([
			{
				id: systemId,
				operationId,
				authorId: user.userId,
				kind: 'system',
				content: 'Moyen Jeanne Leroy créé',
				visibility: 'OPERATION',
				code: 'ASSET_CREATED',
				level: '1',
				targetType: 'asset',
				targetId: temporaryId,
				targetLabel: 'Jeanne Leroy',
			},
			{
				id: manualId,
				operationId,
				authorId: user.userId,
				authorLabel: 'Jeanne Leroy',
				kind: 'manual',
				content: 'Jeanne Leroy part vers le nord',
				visibility: 'OPERATION',
			},
		])

		await deleteAccount(user.email)

		expect(await assetName(temporaryId)).toBe('Moyen temporaire 1')
		expect(await assetName(assetId)).toBe('VL 1')
		const [systemRow] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(systemRow?.targetLabel).toBe('Moyen temporaire 1')
		expect(systemRow?.content).toBe('Moyen Moyen temporaire 1 créé')
		const [manualRow] = await db.select().from(logEntries).where(eq(logEntries.id, manualId))
		expect(manualRow?.content).toBe('Jeanne Leroy part vers le nord')
	})

	it('keeps the name of a temporary Moyen someone else still crews', async () => {
		const user = await createUser('Luc Morel')
		const { organizationId } = await createOrganizationFor(user.userId)
		const other = await createUser('Ana Silva')
		const { operationId, assetId } = await createOperationWithAsset(organizationId)
		const temporaryId = await addTemporaryAsset(operationId, assetId, 'Luc Morel')
		await db.insert(assignments).values([
			{ id: generateId(), operationId, userId: user.userId, assetId: temporaryId },
			{ id: generateId(), operationId, userId: other.userId, assetId: temporaryId },
		])

		await deleteAccount(user.email)

		expect(await assetName(temporaryId)).toBe('Luc Morel')
	})
})
