import { and, db, eq, logEntries, operationMembers, pool } from '@faufil/db'
import type { Context } from '@faufil/shared'
import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { app } from '../index'
import { exportSlots } from './export-slots'
import { createOperationExportRoutes } from './routes'

// `GET /api/operation-export/:operationId/check` answers the download's
// refusals with no body, no export slot taken and no Journal entry.

const routes = createOperationExportRoutes()

let adminCookie: string
let operationId: string

async function cookieOf(ctx: Context): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({
			email: ctx.session?.user.email,
			password: 'correct-horse-battery-staple',
		}),
	})
	return (res.headers.get('set-cookie') ?? '').split(';')[0] as string
}

async function memberCookie(role: 'EDITOR' | 'MEMBER') {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db
		.insert(operationMembers)
		.values({ id: crypto.randomUUID(), operationId, userId, organizationId: null, role })
	return cookieOf(ctx)
}

function check(cookie: string | null, query: string, on = routes) {
	return on.request(`/${operationId}/check?${query}`, {
		headers: cookie ? { Cookie: cookie } : {},
	})
}

function exportEntries() {
	return db
		.select({ id: logEntries.id })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, 'OPERATION_EXPORTED')))
}

beforeAll(async () => {
	const admin = await signUpAndAuthenticate()
	adminCookie = await cookieOf(admin.ctx)
	const org = await createOrganizationAs(admin.ctx)
	operationId = (await createOperationWithAssetAs(admin.ctx, org.id)).operation.id
})

afterAll(async () => {
	await pool.end()
})

describe('GET /api/operation-export/:operationId/check', () => {
	it("answers the download's refusals with no body, no slot and no Journal entry", async () => {
		expect((await check(adminCookie, 'data=poi&names=1')).status).toBe(204)
		expect((await check(await memberCookie('EDITOR'), 'data=poi')).status).toBe(204)
		const refused = await check(await memberCookie('MEMBER'), 'data=poi')
		expect(refused.status).toBe(403)
		expect(await refused.json()).toEqual({ error: 'FORBIDDEN' })
		expect((await check(null, 'data=poi')).status).toBe(401)
		expect((await check(adminCookie, 'data=')).status).toBe(400)
		expect(await exportEntries()).toHaveLength(0)
	})

	it('says 429 while every place is taken, without taking a place itself', async () => {
		const limited = createOperationExportRoutes({ slots: exportSlots(1) })
		expect((await check(adminCookie, 'data=poi', limited)).status).toBe(204)
		expect((await check(adminCookie, 'data=poi', limited)).status).toBe(204)
		const running = await limited.request(`/${operationId}?data=poi`, {
			headers: { Cookie: adminCookie },
		})
		const refused = await check(adminCookie, 'data=poi', limited)
		expect(refused.status).toBe(429)
		expect(await refused.json()).toEqual({ error: 'TOO_MANY_EXPORTS' })
		await running.arrayBuffer()
		expect((await check(adminCookie, 'data=poi', limited)).status).toBe(204)
	})
})
