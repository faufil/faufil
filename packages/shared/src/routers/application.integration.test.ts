// `application.listMine`/`revoke` only ever touch the caller's own accord. The full
// OAuth flow is tested over HTTP in apps/api (application-oauth.integration.test.ts); here
// the rows are written directly.
import {
	db,
	eq,
	oauthAccessTokens,
	oauthConsents,
	oauthRefreshTokens,
	pool,
	users,
} from '@faufil/db'
import { QGIS_APPLICATION_CLIENT_ID, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function grantQgis(userId: string) {
	const now = new Date()
	await db.insert(oauthConsents).values({
		id: generateId(),
		clientId: QGIS_APPLICATION_CLIENT_ID,
		userId,
		scopes: ['layers:read', 'offline_access'],
		createdAt: now,
		updatedAt: now,
	})
	const refreshId = generateId()
	await db.insert(oauthRefreshTokens).values({
		id: refreshId,
		token: `hashed-refresh-${refreshId}`,
		clientId: QGIS_APPLICATION_CLIENT_ID,
		userId,
		scopes: ['layers:read', 'offline_access'],
		expiresAt: new Date(now.getTime() + 60_000),
		createdAt: now,
	})
	await db.insert(oauthAccessTokens).values({
		id: generateId(),
		token: `hashed-access-${refreshId}`,
		clientId: QGIS_APPLICATION_CLIENT_ID,
		userId,
		refreshId,
		scopes: ['layers:read', 'offline_access'],
		expiresAt: new Date(now.getTime() + 60_000),
		createdAt: now,
	})
}

async function tokenCount(userId: string): Promise<number> {
	const access = await db
		.select()
		.from(oauthAccessTokens)
		.where(eq(oauthAccessTokens.userId, userId))
	const refresh = await db
		.select()
		.from(oauthRefreshTokens)
		.where(eq(oauthRefreshTokens.userId, userId))
	return access.length + refresh.length
}

describe('application router', () => {
	it('lists the caller’s Applications with permissions only, never offline_access', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		await grantQgis(userId)

		const listed = await createCaller(ctx).application.listMine()
		expect(listed).toEqual([
			expect.objectContaining({
				clientId: QGIS_APPLICATION_CLIENT_ID,
				name: 'QGIS',
				permissions: ['layers:read'],
			}),
		])
	})

	it('another person neither sees nor revokes the accord', async () => {
		const victim = await signUpAndAuthenticate()
		const other = await signUpAndAuthenticate()
		await grantQgis(victim.userId)

		expect(await createCaller(other.ctx).application.listMine()).toEqual([])
		await expect(
			createCaller(other.ctx).application.revoke({ clientId: QGIS_APPLICATION_CLIENT_ID }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		expect(await tokenCount(victim.userId)).toBe(2)

		await createCaller(victim.ctx).application.revoke({ clientId: QGIS_APPLICATION_CLIENT_ID })
		expect(await tokenCount(victim.userId)).toBe(0)
		expect(await createCaller(victim.ctx).application.listMine()).toEqual([])
	})

	it('the consent and tokens go with the account', async () => {
		const { userId } = await signUpAndAuthenticate()
		await grantQgis(userId)
		await db.delete(users).where(eq(users.id, userId))
		expect(await tokenCount(userId)).toBe(0)
		const consents = await db.select().from(oauthConsents).where(eq(oauthConsents.userId, userId))
		expect(consents).toEqual([])
	})
})
