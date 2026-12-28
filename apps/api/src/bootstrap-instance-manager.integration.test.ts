import { db, eq, instanceManagers, users } from '@faufil/db'
import { beforeEach, describe, expect, it } from 'vitest'

import { bootstrapInstanceManager } from './bootstrap-instance-manager'

async function seedUser(email: string): Promise<string> {
	const id = crypto.randomUUID()
	await db
		.insert(users)
		.values({ id, name: 'Bootstrap Test', email: email.toLowerCase(), emailVerified: true })
	return id
}

// `instance_managers` is a small instance-wide singleton set. Reset it before each test,
// so the "aucun IM n'existe encore" precondition is deterministic. This also wipes the
// managers other files rely on: `pnpm test` runs this file alone, after the others.
beforeEach(async () => {
	await db.delete(instanceManagers)
})

describe('bootstrapInstanceManager', () => {
	it('promeut le compte correspondant quand aucun Instance Manager n’existe', async () => {
		const email = `im-boot-${crypto.randomUUID()}@example.test`
		const userId = await seedUser(email)

		await bootstrapInstanceManager(email)

		const [row] = await db
			.select()
			.from(instanceManagers)
			.where(eq(instanceManagers.userId, userId))
		expect(row).toMatchObject({ userId, grantedByUserId: null })
	})

	it('normalise la casse de l’email avant de chercher le compte', async () => {
		const email = `IM-Boot-${crypto.randomUUID()}@Example.test`
		const userId = await seedUser(email)

		await bootstrapInstanceManager(`  ${email}  `)

		const [row] = await db
			.select()
			.from(instanceManagers)
			.where(eq(instanceManagers.userId, userId))
		expect(row?.userId).toBe(userId)
	})

	it('est un no-op quand un Instance Manager existe déjà', async () => {
		const existingId = await seedUser(`im-existing-${crypto.randomUUID()}@example.test`)
		await db.insert(instanceManagers).values({ userId: existingId })

		const email = `im-boot-${crypto.randomUUID()}@example.test`
		const candidateId = await seedUser(email)

		await bootstrapInstanceManager(email)

		const rows = await db.select().from(instanceManagers)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.userId).toBe(existingId)
		const [candidate] = await db
			.select()
			.from(instanceManagers)
			.where(eq(instanceManagers.userId, candidateId))
		expect(candidate).toBeUndefined()
	})

	it('est un no-op (sans throw) quand l’email ne correspond à aucun compte', async () => {
		await bootstrapInstanceManager(`nobody-${crypto.randomUUID()}@example.test`)

		const rows = await db.select().from(instanceManagers)
		expect(rows).toHaveLength(0)
	})

	it('ne fait rien quand la variable est absente', async () => {
		await bootstrapInstanceManager(undefined)

		const rows = await db.select().from(instanceManagers)
		expect(rows).toHaveLength(0)
	})
})
