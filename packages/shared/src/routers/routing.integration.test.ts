import { and, db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('routing router', () => {
	it('is unavailable when the Operation has no declared Périmètre', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Coverage No Perimeter Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		expect(await caller.routing.coverage({ operationId: operation.id })).toEqual({
			status: 'unavailable',
		})
	})

	it('is unavailable even with a declared Périmètre when no extent is configured', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Coverage No Extent Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		await caller.operation.update({
			id: operation.id,
			perimeter: { west: 4.0, south: 45.0, east: 5.0, north: 46.0 },
		})

		expect(await caller.routing.coverage({ operationId: operation.id })).toEqual({
			status: 'unavailable',
		})
	})

	it('allows every Operation role, including Observateur and Acteur — read-only', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Coverage Role Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		for (const role of ['EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR'] as const) {
			const { userId, ctx } = await signUpAndAuthenticate()
			await db.insert(operationMembers).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				organizationId: org.id,
				role,
			})
			await expect(
				createCaller(ctx).routing.coverage({ operationId: operation.id }),
			).resolves.toEqual({ status: 'unavailable' })
		}
	})

	it('rejects a caller with no role on the Operation at all', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Coverage No Role Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		await expect(
			createCaller(strangerCtx).routing.coverage({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// routing.coverage is the other of the two doors
	// OBSERVER is allowlisted on (geocode.integration.test.ts's own rate-limit
	// test carries the full reasoning): a public-link visitor looping this is a
	// paid-external-API/DoS concern, throttled at 30/min, ADMIN/EDITOR/MEMBER/
	// ACTEUR never affected.
	it('rate-limits an OBSERVER caller at 30/min (TOO_MANY_REQUESTS on the 31st)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Coverage Observer Rate Limit Op',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const { userId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: null,
			role: 'OBSERVER',
		})

		const caller = createCaller(observerCtx)
		for (let i = 0; i < 30; i++) {
			await caller.routing.coverage({ operationId: operation.id })
		}
		await expect(caller.routing.coverage({ operationId: operation.id })).rejects.toMatchObject({
			code: 'TOO_MANY_REQUESTS',
		})
	})

	it('never rate-limits a non-OBSERVER caller (ADMIN passes well past 30 calls)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Coverage Admin No Rate Limit Op',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const caller = createCaller(adminCtx)
		for (let i = 0; i < 31; i++) {
			await expect(caller.routing.coverage({ operationId: operation.id })).resolves.toEqual({
				status: 'unavailable',
			})
		}
	})
})
