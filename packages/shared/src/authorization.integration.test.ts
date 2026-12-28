import { db, eq, instanceManagers, pool, userFlags } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { isExperimental } from './authorization'
import { createCaller, signUpAndAuthenticate } from './testing/router-harness'
import type { Context } from './trpc-context'

afterAll(async () => {
	await pool.end()
})

// The `experimental` flag's single effective-value
// computation: stored flag OR Instance Manager, never persisted anywhere.
describe('isExperimental (the experimental flag)', () => {
	function authedSession(ctx: Context): NonNullable<Context['session']> {
		if (!ctx.session) throw new Error('expected an authenticated context')
		return ctx.session
	}

	it('is false for an ordinary account with no row and no Instance Manager grant', async () => {
		const { ctx } = await signUpAndAuthenticate()
		expect(await isExperimental(authedSession(ctx))).toBe(false)
	})

	it('is true for an Instance Manager, without writing a user_flags row', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })

		expect(await isExperimental(authedSession(ctx))).toBe(true)

		const [flag] = await db.select().from(userFlags).where(eq(userFlags.userId, userId))
		expect(flag).toBeUndefined()
	})

	it('is true for an ordinary account whose own row carries experimental = true', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(userFlags).values({ userId, experimental: true })

		expect(await isExperimental(authedSession(ctx))).toBe(true)
	})

	it('drops back to false the instant the Instance Manager grant is revoked, with no row of its own', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		expect(await isExperimental(authedSession(ctx))).toBe(true)

		await db.delete(instanceManagers).where(eq(instanceManagers.userId, userId))
		expect(await isExperimental(authedSession(ctx))).toBe(false)
	})
})

describe('instanceAdmin.amExperimental (client-facing query)', () => {
	it('reflects the effective value, never throwing for a plain authenticated user', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)

		expect(await caller.instanceAdmin.amExperimental()).toEqual({ experimental: false })

		await db.insert(userFlags).values({ userId, experimental: true })
		expect(await caller.instanceAdmin.amExperimental()).toEqual({ experimental: true })
	})
})
