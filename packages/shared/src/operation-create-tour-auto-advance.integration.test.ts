// « Passer seul au POI suivant » is on in an Operation made by
// `operation.create`, while the column default stays false for the Operations created before.
import { db, eq, operations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('operation.create and the passage to the next POI', () => {
	it('switches it on in a new Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const organization = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, organization.id)

		expect(operation.tourAutoAdvanceEnabled).toBe(true)
		const [row] = await db
			.select({ enabled: operations.tourAutoAdvanceEnabled })
			.from(operations)
			.where(eq(operations.id, operation.id))
		expect(row?.enabled).toBe(true)
	})
})
