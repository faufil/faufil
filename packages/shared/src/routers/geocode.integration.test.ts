import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('geocode router', () => {
	it('returns [] when no geocoder is configured — unavailable degrades to empty, never throws', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		// No GEOCODER_BASE_URL in the test env → the unavailable provider → empty list.
		const results = await createCaller(ctx).geocode.search({
			query: 'paris',
			operationId: operation.id,
		})
		expect(results).toEqual([])
	})

	it('rejects a caller who is not a member of the Operation (FORBIDDEN)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { ctx: outsider } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsider).geocode.search({ query: 'paris', operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// An OBSERVER (the role a public-link visitor carries)
	// is throttled at 30/min so a scripted loop can't run up the paid Photon
	// bill; a fresh user per test means the in-memory, per-caller limiter starts
	// clean, no `.reset()` needed.
	it('rate-limits an OBSERVER caller at 30/min (TOO_MANY_REQUESTS on the 31st)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Geocode Observer Rate Limit Op',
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
			await caller.geocode.search({ query: `paris ${i}`, operationId: operation.id })
		}
		await expect(
			caller.geocode.search({ query: 'over the limit', operationId: operation.id }),
		).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
	})

	// The same OBSERVER-only throttle must never touch a role doing legitimate
	// operational work — an Admin issuing the same 31 calls is never limited.
	it('never rate-limits a non-OBSERVER caller (ADMIN passes well past 30 calls)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Geocode Admin No Rate Limit Op',
			owningOrganizationId: org.id,
			type: 'TRAINING',
		})
		const caller = createCaller(adminCtx)
		for (let i = 0; i < 31; i++) {
			await expect(
				caller.geocode.search({ query: `paris ${i}`, operationId: operation.id }),
			).resolves.toEqual([])
		}
	})
})
