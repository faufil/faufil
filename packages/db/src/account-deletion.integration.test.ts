import { generateId } from '@faufil/domain'
import { and, eq, isNull } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { LastAdminError } from './account-deletion'
import {
	PASSWORD,
	addMember,
	createOperationWithAsset,
	createOrganizationFor,
	createUser,
	deleteAccount,
} from './account-deletion-fixtures'
import { auth } from './auth'
import { db, pool } from './db'
import {
	assetStatusDefinitions,
	assetTypes,
	assets,
	assignments,
	authMembers,
	logEntries,
	operations,
	organizations,
	positions,
	sessions,
	users,
} from './schema'

// The whole deletion, driven through Better Auth exactly as
// the tRPC mutation does. What survives is as much the point as what goes: the
// rule is "keep the rows, drop the identifier", and the SET NULL FKs are what
// deliver it — these tests are what prove the two halves actually meet.

afterAll(async () => {
	await pool.end()
})

describe('deleteUser last-Admin guard', () => {
	it('refuses, and deletes nothing, when the caller is the only Admin of a peopled Organization', async () => {
		const owner = await createUser('Sole Admin')
		const { betterAuthOrganizationId } = await createOrganizationFor(owner.userId)
		const other = await createUser('Colleague')
		await addMember(betterAuthOrganizationId, other.userId, 'EDITOR')

		await expect(deleteAccount(owner.email)).rejects.toThrow(LastAdminError)

		// "Refuse" means refuse — the account is still there, not half-deleted.
		const [stillThere] = await db.select().from(users).where(eq(users.id, owner.userId))
		expect(stillThere).toBeDefined()
	})

	it('names the blocking Organizations so the client can say which', async () => {
		const owner = await createUser('Sole Admin')
		const { betterAuthOrganizationId } = await createOrganizationFor(owner.userId, 'Secours du Val')
		const other = await createUser('Colleague')
		await addMember(betterAuthOrganizationId, other.userId, 'MEMBER')

		await expect(deleteAccount(owner.email)).rejects.toMatchObject({
			code: 'LAST_ADMIN',
			organizations: [expect.objectContaining({ name: 'Secours du Val' })],
		})
	})

	it('allows the only Admin who is also the only member, leaving the Organization behind', async () => {
		const owner = await createUser('Solo Admin')
		const { organizationId } = await createOrganizationFor(owner.userId, 'Solo Org')

		await expect(deleteAccount(owner.email)).resolves.toMatchObject({ success: true })

		const [organization] = await db
			.select()
			.from(organizations)
			.where(eq(organizations.id, organizationId))
		// Left as a shell for operator cleanup.
		expect(organization).toBeDefined()
	})

	it('allows an Admin when a co-Admin remains', async () => {
		const owner = await createUser('First Admin')
		const { betterAuthOrganizationId } = await createOrganizationFor(owner.userId)
		const coAdmin = await createUser('Second Admin')
		await addMember(betterAuthOrganizationId, coAdmin.userId, 'ADMIN')

		await expect(deleteAccount(owner.email)).resolves.toMatchObject({ success: true })
	})
})

describe('what a deletion leaves behind', () => {
	it('removes the account and revokes its sessions', async () => {
		const user = await createUser()
		await createOrganizationFor(user.userId)

		await deleteAccount(user.email)

		expect(await db.select().from(users).where(eq(users.id, user.userId))).toHaveLength(0)
		expect(await db.select().from(sessions).where(eq(sessions.userId, user.userId))).toHaveLength(0)
		// And the credentials are gone with it, so signing back in is impossible.
		await expect(
			auth.api.signInEmail({ body: { email: user.email, password: PASSWORD } }),
		).rejects.toThrow()
	})

	it('ends the live Assignment instead of leaving an anonymous crew slot open', async () => {
		const user = await createUser()
		const { organizationId } = await createOrganizationFor(user.userId)
		const { operationId, assetId } = await createOperationWithAsset(organizationId)
		const assignmentId = generateId()
		await db
			.insert(assignments)
			.values({ id: assignmentId, operationId, userId: user.userId, assetId })

		await deleteAccount(user.email)

		const [row] = await db.select().from(assignments).where(eq(assignments.id, assignmentId))
		// The history row survives, anonymized — and is closed, so no roster shows the
		// Moyen crewed by a ghost.
		expect(row).toBeDefined()
		expect(row?.userId).toBeNull()
		expect(row?.endedAt).not.toBeNull()
		expect(
			await db
				.select()
				.from(assignments)
				.where(and(eq(assignments.assetId, assetId), isNull(assignments.endedAt))),
		).toHaveLength(0)
	})

	it('anonymizes position history rather than erasing it', async () => {
		const user = await createUser()
		const { organizationId } = await createOrganizationFor(user.userId)
		const { operationId, assetId } = await createOperationWithAsset(organizationId)
		const positionId = generateId()
		await db.insert(positions).values({
			id: positionId,
			operationId,
			assetId,
			userId: user.userId,
			lat: 48.85,
			lon: 2.35,
			accuracy: 5,
			capturedAt: new Date(),
			receivedAt: new Date(),
		})

		await deleteAccount(user.email)

		const [row] = await db.select().from(positions).where(eq(positions.id, positionId))
		expect(row).toBeDefined()
		expect(row?.userId).toBeNull()
		expect(row?.lat).toBeCloseTo(48.85)
	})

	it('anonymizes a `system` Journal entry but keeps a `manual` one attributed', async () => {
		const user = await createUser('Jean Dupont')
		const { organizationId } = await createOrganizationFor(user.userId)
		const { operationId } = await createOperationWithAsset(organizationId)

		const systemId = generateId()
		await db.insert(logEntries).values({
			id: systemId,
			operationId,
			authorId: user.userId,
			kind: 'system',
			content: 'Moyen VL 1 créé',
			visibility: 'OPERATION',
			code: 'ASSET_CREATED',
			level: '1',
		})
		const manualId = generateId()
		await db.insert(logEntries).values({
			id: manualId,
			operationId,
			authorId: user.userId,
			// What `logEntry.create` now stamps at write time.
			authorLabel: 'Jean Dupont',
			kind: 'manual',
			content: '14:32 — renforts envoyés au nord',
			visibility: 'OPERATION',
		})

		await deleteAccount(user.email)

		const [systemRow] = await db.select().from(logEntries).where(eq(logEntries.id, systemId))
		expect(systemRow?.authorId).toBeNull()
		expect(systemRow?.authorLabel).toBeNull()
		expect(systemRow?.content).toBe('Moyen VL 1 créé')

		const [manualRow] = await db.select().from(logEntries).where(eq(logEntries.id, manualId))
		// A deliberate narrative stays nominative indefinitely.
		expect(manualRow?.authorId).toBeNull()
		expect(manualRow?.authorLabel).toBe('Jean Dupont')
	})
})
