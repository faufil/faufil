import { pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('organization router — default Types', () => {
	// The default Types carry the blocking kind and the danger, so a
	// Zone drawn as « Interdite » is avoided by itineraries without editing it first.
	it('seeds « Interdite » and « Dangereuse » as interdite and « Zone dangereuse » as dangerous, down to a new Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Default Types Kind Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const zoneTypes = await caller.zoneType.list({ operationId: operation.id })
		const kindByName = Object.fromEntries(zoneTypes.map((t) => [t.name, t.defaultKind]))
		expect(kindByName).toEqual({
			Interdite: 'interdite',
			Dangereuse: 'interdite',
			Information: 'information',
		})

		const poiTypes = await caller.poiType.list({ operationId: operation.id })
		const dangerousNames = poiTypes.filter((t) => t.dangerous).map((t) => t.name)
		expect(dangerousNames).toEqual(['Zone dangereuse'])
	})
})
