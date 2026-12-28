import { db, pool, trainingCharacters, users } from '@faufil/db'
import { generateId, trainingCharacterEmail } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { getInstanceStats } from './instance-stats'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('getInstanceStats and Personnages', () => {
	it('counts neither a Personnage nor its creation day among the Users', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const before = await getInstanceStats()

		const userId = generateId()
		const now = new Date()
		await db.insert(users).values({
			id: userId,
			name: 'Léa',
			email: trainingCharacterEmail(userId),
			emailVerified: false,
			createdAt: now,
			updatedAt: now,
		})
		await db.insert(trainingCharacters).values({ userId, operationId: operation.id })

		const after = await getInstanceStats()
		expect(after.users.total).toBe(before.users.total)
		expect(after.users.createdLast30Days).toBe(before.users.createdLast30Days)
	})
})
