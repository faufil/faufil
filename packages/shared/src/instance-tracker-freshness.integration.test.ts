import { db, eq, instanceManagers, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// What the Terrain page needs beyond the freshness itself: the Organisation's logo and tag
// for the group header, and the e-mail its search reads.
describe('instanceAdmin.listTrackerFreshness, group header and search', () => {
	it("gives the Organisation's tag and logo, and the Tracker's e-mail", async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		const org = await createOrganizationAs(ctx)
		const logoUrl = 'https://exemple.org/logo.png'
		await db.update(organizations).set({ logoUrl }).where(eq(organizations.id, org.id))
		const caller = createCaller(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })

		const rows = await caller.instanceAdmin.listTrackerFreshness({ operationId: operation.id })
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			organizationTag: org.tag,
			organizationLogoUrl: logoUrl,
			trackerEmail: expect.stringMatching(/@example\.test$/),
		})
	})
})
