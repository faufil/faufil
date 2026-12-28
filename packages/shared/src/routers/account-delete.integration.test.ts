// `account.deleteMyAccount` through the tRPC caller, the call both apps make.
// The rules themselves (last-Admin guard, anonymization) are tested against Better Auth
// in packages/db/src/account-deletion.integration.test.ts, with the same fixtures. This
// file checks the router around them: the session guard, the LastAdminError → CONFLICT
// mapping, and that the caller's session is gone after.

import { auth, db, eq, pool, sessions, users } from '@faufil/db'
import {
	PASSWORD,
	addMember,
	createOrganizationFor,
	createUser,
	headersFor,
} from '@faufil/db/src/account-deletion-fixtures'
import type { TRPCError } from '@trpc/server'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import { appRouter } from '../router'
import { createCallerFactory } from '../trpc'
import type { Context } from '../trpc-context'

const createCaller = createCallerFactory(appRouter)

// Real request headers, as the apps send: `auth.api.deleteUser` resolves the session from
// them, not from `ctx.session`.
async function contextFor(user: { userId: string; email: string }): Promise<Context> {
	const headers = await headersFor(user.email)
	const [account] = await db.select().from(users).where(eq(users.id, user.userId))
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, user.userId))
	if (!account || !session) throw new Error('no user or session row after sign-in')
	return {
		session: { session: session as unknown as Session, user: account as unknown as User },
		headers,
	}
}

describe('account.deleteMyAccount', () => {
	it('refuses an anonymous caller', async () => {
		await expect(createCaller({ session: null }).account.deleteMyAccount()).rejects.toMatchObject({
			code: 'UNAUTHORIZED',
		} satisfies Partial<TRPCError>)
	})

	it('refuses the last Admin of an Organization with other members, and deletes nothing', async () => {
		const owner = await createUser('Sole Admin')
		const { betterAuthOrganizationId } = await createOrganizationFor(owner.userId, 'Secours du Val')
		const colleague = await createUser('Colleague')
		await addMember(betterAuthOrganizationId, colleague.userId, 'EDITOR')
		const context = await contextFor(owner)

		await expect(createCaller(context).account.deleteMyAccount()).rejects.toMatchObject({
			code: 'CONFLICT',
			cause: {
				code: 'LAST_ADMIN',
				organizations: [expect.objectContaining({ name: 'Secours du Val' })],
			},
		})

		expect(await db.select().from(users).where(eq(users.id, owner.userId))).toHaveLength(1)
		expect(await auth.api.getSession({ headers: context.headers as Headers })).not.toBeNull()
	})

	it('deletes the account and ends its session', async () => {
		const member = await createUser('Leaving Member')
		const context = await contextFor(member)

		await expect(createCaller(context).account.deleteMyAccount()).resolves.toEqual({
			deleted: true,
		})

		expect(await db.select().from(users).where(eq(users.id, member.userId))).toHaveLength(0)
		expect(await db.select().from(sessions).where(eq(sessions.userId, member.userId))).toHaveLength(
			0,
		)
		expect(await auth.api.getSession({ headers: context.headers as Headers })).toBeNull()
		await expect(
			auth.api.signInEmail({ body: { email: member.email, password: PASSWORD } }),
		).rejects.toThrow()
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
