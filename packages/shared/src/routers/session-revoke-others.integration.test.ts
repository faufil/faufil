import { db, eq, sessions } from '@faufil/db'
import { describe, expect, it } from 'vitest'

import { isRevokedSessionToken } from '../session-revocation'
import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

describe('session router — revokeOthersMine', () => {
	// « Déconnecter les autres »: every other session leaves the same tombstone as a
	// single revocation, so a phone among them wipes itself; the current one lives on.
	it('revokeOthersMine kills every other session of the caller and keeps the current one', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const { userId: strangerId } = await signUpAndAuthenticate()
		const plant = async (owner: string) => {
			const row = {
				id: crypto.randomUUID(),
				token: `planted-${crypto.randomUUID()}`,
				userId: owner,
				expiresAt: new Date(Date.now() + 86_400_000),
				createdAt: new Date(),
				updatedAt: new Date(),
				userAgent: 'okhttp/4.12.0',
			}
			await db.insert(sessions).values(row)
			return row
		}
		const phone = await plant(userId)
		const laptop = await plant(userId)
		const strangers = await plant(strangerId)

		const result = await createCaller(ctx).session.revokeOthersMine()

		expect(result).toEqual({ revoked: 2 })
		const listed = await createCaller(ctx).session.listMine()
		expect(listed.map((row) => row.isCurrent)).toEqual([true])
		expect(await isRevokedSessionToken(phone.token)).toBe(true)
		expect(await isRevokedSessionToken(laptop.token)).toBe(true)
		const untouched = await db.select().from(sessions).where(eq(sessions.id, strangers.id))
		expect(untouched).toHaveLength(1)
	})
})
