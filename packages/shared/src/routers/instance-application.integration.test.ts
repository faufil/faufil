// The Instance Manager declares and disables Applications. The OAuth flow of a
// declared Application is tested over HTTP in apps/api
// (application-declared.integration.test.ts).
import {
	agents,
	asc,
	db,
	eq,
	hashApplicationClientSecret,
	instanceAuditLog,
	instanceManagers,
	oauthClients,
	pool,
} from '@faufil/db'
import { QGIS_APPLICATION_CLIENT_ID } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

async function instanceManager() {
	const signedUp = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId: signedUp.userId })
	return signedUp
}

const website = {
	name: 'Tableau de bord',
	kind: 'web' as const,
	redirectUris: ['https://exemple.org/callback'],
	permissions: ['operations:read' as const, 'layers:read' as const],
}

async function auditActions(clientId: string): Promise<string[]> {
	const rows = await db
		.select({ action: instanceAuditLog.action })
		.from(instanceAuditLog)
		.where(eq(instanceAuditLog.targetId, clientId))
		.orderBy(asc(instanceAuditLog.createdAt))
	return rows.map((row) => row.action)
}

describe('instanceApplication', () => {
	it('declares a website Application whose secret is shown once and stored hashed', async () => {
		const { ctx } = await instanceManager()
		const caller = createCaller(ctx)

		const declared = await caller.instanceApplication.declare(website)
		expect(declared).toMatchObject({
			name: 'Tableau de bord',
			kind: 'web',
			permissions: ['operations:read', 'layers:read'],
			disabled: false,
			builtIn: false,
		})
		expect(declared.clientSecret).toMatch(/^fcs_/)

		const [row] = await db
			.select()
			.from(oauthClients)
			.where(eq(oauthClients.clientId, declared.clientId))
		const secret = declared.clientSecret?.slice(4) ?? ''
		expect(row?.clientSecret).toBe(hashApplicationClientSecret(secret))
		expect(row?.clientSecret).not.toContain(secret)
		expect(row?.tokenEndpointAuthMethod).toBe('client_secret_basic')
		expect(row?.scopes).toEqual(['operations:read', 'layers:read', 'offline_access'])

		const listed = await caller.instanceApplication.list()
		const again = listed.find((application) => application.clientId === declared.clientId)
		expect(again).toBeDefined()
		expect(again).not.toHaveProperty('clientSecret')
		expect(listed.find((application) => application.builtIn)?.clientId).toBe(
			QGIS_APPLICATION_CLIENT_ID,
		)
		expect(await auditActions(declared.clientId)).toEqual(['application.declared'])
	})

	it('declares an installed Application with no secret', async () => {
		const { ctx } = await instanceManager()
		const declared = await createCaller(ctx).instanceApplication.declare({
			...website,
			kind: 'installed',
			redirectUris: ['http://127.0.0.1/callback', 'http://[::1]/cb', 'http://localhost:8080/'],
		})
		expect(declared.clientSecret).toBeNull()
		const [row] = await db
			.select()
			.from(oauthClients)
			.where(eq(oauthClients.clientId, declared.clientId))
		expect(row?.clientSecret).toBeNull()
		expect(row?.tokenEndpointAuthMethod).toBe('none')
	})

	it('refuses http:// away from the computer itself, and a permission off the list', async () => {
		const { ctx } = await instanceManager()
		const caller = createCaller(ctx)
		for (const redirectUri of [
			'http://exemple.org/callback',
			'http://192.168.1.10/callback',
			'ftp://exemple.org/',
			'https://exemple.org/cb#fragment',
			'pas une adresse',
		]) {
			await expect(
				caller.instanceApplication.declare({ ...website, redirectUris: [redirectUri] }),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
		await expect(
			caller.instanceApplication.declare({
				...website,
				permissions: ['operations:write'] as never,
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		await expect(
			caller.instanceApplication.declare({ ...website, permissions: [] }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	// QGIS goes through the same procedure: `builtIn` changes nothing about disabling. It is
	// not disabled here, since the OAuth tests of apps/api use it on the same database.
	it('disables and enables an Application, each step in the register', async () => {
		const { ctx } = await instanceManager()
		const caller = createCaller(ctx)
		const { clientId } = await caller.instanceApplication.declare(website)

		const disabled = await caller.instanceApplication.setDisabled({ clientId, disabled: true })
		expect(disabled.disabled).toBe(true)
		const enabled = await caller.instanceApplication.setDisabled({ clientId, disabled: false })
		expect(enabled.disabled).toBe(false)
		expect(await auditActions(clientId)).toEqual([
			'application.declared',
			'application.disabled',
			'application.enabled',
		])

		await expect(
			caller.instanceApplication.setDisabled({ clientId: 'inconnue', disabled: true }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('is refused to a person who is not Instance Manager, to an Agent and to an instance key', async () => {
		const { ctx: personCtx } = await signUpAndAuthenticate()
		await expect(createCaller(personCtx).instanceApplication.list()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			createCaller(personCtx).instanceApplication.declare(website),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const { userId: agentUserId, ctx: agentBase } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId: agentUserId })
		await db.insert(instanceManagers).values({ userId: agentUserId })
		const agentCtx: Context = { ...agentBase, agent: { recordRefusal: async () => {} } }
		await expect(createCaller(agentCtx).instanceApplication.list()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		const { ctx: managerCtx } = await instanceManager()
		const keyCtx: Context = { ...managerCtx, apiKey: { id: 'key', permissions: {} } }
		await expect(createCaller(keyCtx).instanceApplication.list()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			createCaller(keyCtx).instanceApplication.setDisabled({
				clientId: QGIS_APPLICATION_CLIENT_ID,
				disabled: true,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
