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
import { assets, assignments, messages } from './schema'

afterAll(async () => {
	await pool.end()
})

describe('temporary Moyen renamed in the Messages that join or mention it', () => {
	it('replaces the name in the place, the label and the mentions', async () => {
		const user = await createUser('Jeanne Leroy')
		const author = await createUser('Paul Martin')
		const { organizationId } = await createOrganizationFor(user.userId)
		const { operationId, assetId } = await createOperationWithAsset(organizationId)
		const [model] = await db.select().from(assets).where(eq(assets.id, assetId))
		if (!model) throw new Error('model asset missing')
		const temporaryId = generateId()
		await db.insert(assets).values({
			id: temporaryId,
			operationId,
			organizationId,
			name: 'Jeanne Leroy',
			assetTypeId: model.assetTypeId,
			statusId: model.statusId,
			temporary: true,
		})
		await db
			.insert(assignments)
			.values({ id: generateId(), operationId, userId: user.userId, assetId: temporaryId })
		const place = {
			kind: 'asset' as const,
			id: temporaryId,
			name: 'Jeanne Leroy',
			icon: null,
			lat: null,
			lon: null,
			positionAt: null,
		}
		const labelled = generateId()
		const mentioning = generateId()
		const base = {
			operationId,
			targetType: 'operation' as const,
			authorId: author.userId,
			authorOrganizationId: organizationId,
		}
		await db.insert(messages).values([
			{ ...base, id: labelled, text: 'Jeanne Leroy', location: place },
			{
				...base,
				id: mentioning,
				text: '@Jeanne Leroy et @VL 1',
				mentions: [
					{ assetId: temporaryId, start: 0, length: 13 },
					{ assetId, start: 17, length: 5 },
				],
			},
		])

		await deleteAccount(user.email)

		const [first] = await db.select().from(messages).where(eq(messages.id, labelled))
		expect(first?.text).toBe('Moyen temporaire 1')
		expect(first?.location?.name).toBe('Moyen temporaire 1')
		const [second] = await db.select().from(messages).where(eq(messages.id, mentioning))
		expect(second?.text).toBe('@Moyen temporaire 1 et @VL 1')
		expect(second?.mentions).toEqual([
			{ assetId: temporaryId, start: 0, length: 19 },
			{ assetId, start: 23, length: 5 },
		])
	})
})
