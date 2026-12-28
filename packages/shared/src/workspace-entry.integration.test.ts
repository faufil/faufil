import { and, db, eq, logEntries, pool } from '@faufil/db'
import type { Session } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'
import type { Context } from './trpc-context'

afterAll(async () => {
	await pool.end()
})

async function sessionLines(operationId: string, userId: string) {
	return db
		.select({ code: logEntries.code, content: logEntries.content })
		.from(logEntries)
		.where(and(eq(logEntries.operationId, operationId), eq(logEntries.authorId, userId)))
		.then((rows) => rows.filter((row) => row.code?.endsWith('_SESSION_STARTED')))
}

// A later login of the same person: Better Auth writes a new session row.
function nextLogin(ctx: Context): Context {
	if (!ctx.session) throw new Error('no session')
	const session = { ...ctx.session.session, id: crypto.randomUUID(), createdAt: new Date() }
	return { ...ctx, session: { ...ctx.session, session: session as Session } }
}

describe('operation.enterWorkspace (one Journal line per login session)', () => {
	it('writes nothing more on reloads, and one line after a new login', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		for (let reload = 0; reload < 10; reload++) {
			await caller.operation.enterWorkspace({ operationId: operation.id, source: 'pc' })
		}
		expect(await sessionLines(operation.id, userId)).toEqual([
			{
				code: 'OPERATION_PC_SESSION_STARTED',
				content: 'Connexion de Router Test User (Faufil Coordination).',
			},
		])

		await new Promise((resolve) => setTimeout(resolve, 5))
		await createCaller(nextLogin(ctx)).operation.enterWorkspace({
			operationId: operation.id,
			source: 'pc',
		})
		expect(await sessionLines(operation.id, userId)).toHaveLength(2)
	})

	it('keeps one line when two tabs open at the same instant', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		await Promise.all(
			Array.from({ length: 5 }, () =>
				caller.operation.enterWorkspace({ operationId: operation.id, source: 'pc' }),
			),
		)
		expect(await sessionLines(operation.id, userId)).toHaveLength(1)
	})

	it('counts the App Terrain apart from Faufil Coordination', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		await caller.operation.enterWorkspace({ operationId: operation.id, source: 'pc' })
		await caller.operation.enterWorkspace({ operationId: operation.id, source: 'field' })
		await caller.operation.enterWorkspace({ operationId: operation.id, source: 'field' })
		const lines = await sessionLines(operation.id, userId)
		expect(lines.map((line) => line.content).sort()).toEqual([
			'Connexion de Router Test User (App Terrain).',
			'Connexion de Router Test User (Faufil Coordination).',
		])
	})
})
