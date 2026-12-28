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
import { phoneMeasures } from './schema'

afterAll(async () => {
	await pool.end()
})

// No foreign key to `users`, so the account deletion erases them itself.
describe('Phone Measures on account deletion', () => {
	it("erases the person's measures at once, and keeps everyone else's", async () => {
		const leaving = await createUser('Leaving Person')
		const staying = await createUser('Staying Person')
		const { organizationId } = await createOrganizationFor(staying.userId)
		const { operationId } = await createOperationWithAsset(organizationId)
		const measure = (userId: string) => ({
			id: generateId(),
			userId,
			operationId,
			source: 'phone' as const,
			capturedAt: new Date(),
			launchId: 'L1',
			seq: 1,
		})
		await db.insert(phoneMeasures).values([measure(leaving.userId), measure(staying.userId)])

		await deleteAccount(leaving.email)

		const rowsOf = (userId: string) =>
			db.select().from(phoneMeasures).where(eq(phoneMeasures.userId, userId))
		expect(await rowsOf(leaving.userId)).toHaveLength(0)
		expect(await rowsOf(staying.userId)).toHaveLength(1)
	})
})
