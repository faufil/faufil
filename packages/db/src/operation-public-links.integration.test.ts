// The DB-level half of "secret is null on every link whose Operation
// isn't TRAINING": a raw insert bypassing packages/shared's router entirely,
// asserting the CHECK constraint itself rejects the forbidden combination, not
// just that the router happens to never produce it.
import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import { operationPublicLinks, operations, organizations } from './schema'

afterAll(async () => {
	await pool.end()
})

async function createUser(label: string): Promise<string> {
	const email = `operation-public-link-schema-${label}-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: `Schema Test ${label}` },
	})
	return signUpResult.user.id
}

async function createOrganizationAndOperation(type: 'REAL' | 'TRAINING') {
	const adminUserId = await createUser('admin')
	const authOrg = await auth.api.createOrganization({
		body: { name: 'Public Link Schema Org', slug: crypto.randomUUID(), userId: adminUserId },
	})
	if (!authOrg) throw new Error('createOrganization returned null')

	const organizationId = generateId()
	await db.insert(organizations).values({
		id: organizationId,
		betterAuthOrganizationId: authOrg.id,
		name: 'Public Link Schema Org',
		tag: `PL-${crypto.randomUUID()}`,
	})

	const operationId = generateId()
	await db.insert(operations).values({
		id: operationId,
		name: `Public Link Schema Op (${type})`,
		owningOrganizationId: organizationId,
		type,
	})

	return { operationId, adminUserId }
}

describe('operation_public_links table', () => {
	it('round-trips every column on a TRAINING link, with a non-null plaintext secret', async () => {
		const { operationId, adminUserId } = await createOrganizationAndOperation('TRAINING')
		const serviceUserId = await createUser('service-training')
		const id = generateId()

		await db.insert(operationPublicLinks).values({
			id,
			operationId,
			label: 'Mairie de Test',
			secretHash: `hash-training-${crypto.randomUUID()}`,
			secret: 'clear-secret',
			serviceUserId,
			operationType: 'TRAINING',
			createdBy: adminUserId,
		})

		const [row] = await db
			.select()
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.id, id))
		expect(row?.secret).toBe('clear-secret')
		expect(row?.viewCount).toBe(0)
		expect(row?.revokedAt).toBeNull()
		expect(row?.operationType).toBe('TRAINING')
	})

	it('allows a null secret on a REAL-snapshotted link', async () => {
		const { operationId, adminUserId } = await createOrganizationAndOperation('REAL')
		const serviceUserId = await createUser('service-real-null')

		await expect(
			db.insert(operationPublicLinks).values({
				id: generateId(),
				operationId,
				label: 'Préfecture Test',
				secretHash: `hash-${crypto.randomUUID()}`,
				secret: null,
				serviceUserId,
				operationType: 'REAL',
				createdBy: adminUserId,
			}),
		).resolves.not.toThrow()
	})

	// The acceptance criterion: a raw insert bypassing the router entirely, with
	// a REAL snapshot AND a non-null plaintext secret, must be rejected by the
	// database itself, since application code could be
	// bypassed or buggy.
	it('rejects a non-null secret on a REAL-snapshotted link — enforced by the DB CHECK, not just the router', async () => {
		const { operationId, adminUserId } = await createOrganizationAndOperation('REAL')
		const serviceUserId = await createUser('service-real-violation')

		let caught: unknown
		try {
			await db.insert(operationPublicLinks).values({
				id: generateId(),
				operationId,
				label: 'Violation Test',
				secretHash: `hash-${crypto.randomUUID()}`,
				secret: 'should-never-be-allowed',
				serviceUserId,
				operationType: 'REAL',
				createdBy: adminUserId,
			})
		} catch (error) {
			caught = error
		}
		expect(caught).toBeInstanceOf(Error)
		// drizzle wraps the raw pg error ("Failed query: ...") — the actual
		// Postgres constraint-violation message (naming the CHECK by name) is on
		// `.cause`.
		const cause = (caught as Error & { cause?: unknown }).cause
		expect(String(cause)).toMatch(/operation_public_links_secret_training_only/)
	})
})
