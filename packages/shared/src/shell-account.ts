// Completing an invited account (a shell account) used to need only the
// invitation id, which every member of the Operation or Organization can read. It now
// needs a secret that only the invitation email carries: 32 random bytes, sent in the
// link's fragment, stored as a SHA-256 hash in Better Auth's `verifications` table
// (a high-entropy token, so a fast hash is enough, same reasoning as
// operation-public-link-secret.ts). Using it deletes it, so it works once.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import {
	accounts,
	and,
	authMembers,
	db,
	eq,
	gt,
	operationMembers,
	sessions,
	users,
	verifications,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { hashPassword } from 'better-auth/crypto'
import { z } from 'zod'

import type { Transaction } from './live-organization'

type Executor = typeof db | Transaction

function identifierOf(invitationId: string): string {
	return `invitation-account:${invitationId}`
}

function hashSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('hex')
}

async function findUserByEmail(executor: Executor, email: string) {
	const [user] = await executor.select().from(users).where(eq(users.email, email))
	return user ?? null
}

// An account can be completed only while nobody uses it yet: no way to sign in
// (any `accounts` row, password or OAuth), no session (a magic-link sign-in leaves
// one), no Operation and no active Organization membership.
async function isUnusedAccount(executor: Executor, userId: string): Promise<boolean> {
	const checks = await Promise.all([
		executor.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, userId)).limit(1),
		executor.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId)).limit(1),
		executor
			.select({ id: operationMembers.id })
			.from(operationMembers)
			.where(eq(operationMembers.userId, userId))
			.limit(1),
		executor
			.select({ id: authMembers.id })
			.from(authMembers)
			.where(and(eq(authMembers.userId, userId), eq(authMembers.membershipStatus, 'ACTIVE')))
			.limit(1),
	])
	return checks.every((rows) => rows.length === 0)
}

// What the invitation page reads to show the "activate your account" form.
export async function isCompletableAccount(email: string): Promise<boolean> {
	const user = await findUserByEmail(db, email)
	return user === null || (await isUnusedAccount(db, user.id))
}

// Mints the secret for an invitation and replaces any earlier one (a re-send makes the
// previous email's link stop working). Null when the invitee's account is already in
// use: their email then carries no secret.
export async function issueAccountSecret(
	executor: Executor,
	invitation: { id: string; email: string; expiresAt: Date },
): Promise<string | null> {
	const identifier = identifierOf(invitation.id)
	await executor.delete(verifications).where(eq(verifications.identifier, identifier))
	const user = await findUserByEmail(executor, invitation.email)
	if (!user || !(await isUnusedAccount(executor, user.id))) return null

	const secret = randomBytes(32).toString('base64url')
	await executor.insert(verifications).values({
		id: generateId(),
		identifier,
		value: hashSecret(secret),
		expiresAt: invitation.expiresAt,
	})
	return secret
}

// `#code=…` on the invitation link: a fragment never reaches a server log.
export function invitationLink(path: string, secret: string | null): string {
	return secret ? `${path}#code=${secret}` : path
}

function sameHash(a: string, b: string): boolean {
	const left = Buffer.from(a)
	const right = Buffer.from(b)
	return left.length === right.length && timingSafeEqual(left, right)
}

export interface CompleteAccountInput {
	invitation: { id: string; email: string }
	secret: string
	name: string
	newPassword: string
}

// Sets the password directly via Drizzle (the `hashPassword` Better Auth's own
// setPassword uses) rather than `auth.api.setPassword`, which needs a session for the
// target user. The secret is deleted in the same transaction, so two
// concurrent calls can't both use it.
export async function completeAccount(input: CompleteAccountInput): Promise<void> {
	const passwordHash = await hashPassword(input.newPassword)
	await db.transaction(async (tx) => {
		const [stored] = await tx
			.delete(verifications)
			.where(
				and(
					eq(verifications.identifier, identifierOf(input.invitation.id)),
					gt(verifications.expiresAt, new Date()),
				),
			)
			.returning()
		if (!stored || !sameHash(stored.value, hashSecret(input.secret))) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}

		const user = await findUserByEmail(tx, input.invitation.email)
		if (!user || !(await isUnusedAccount(tx, user.id))) {
			throw new TRPCError({ code: 'BAD_REQUEST', message: 'Account is already in use' })
		}

		await tx.insert(accounts).values({
			id: generateId(),
			userId: user.id,
			providerId: 'credential',
			accountId: user.id,
			password: passwordHash,
		})
		await tx
			.update(users)
			.set({ name: input.name, emailVerified: true })
			.where(eq(users.id, user.id))
	})
}

export const completeAccountInputSchema = z.object({
	invitationId: z.string().uuid(),
	code: z.string().min(1),
	name: z.string().min(1),
	newPassword: z.string().min(8),
})
