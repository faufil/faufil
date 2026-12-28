import { pool } from '@faufil/db'
import { NO_ACTIVE_ASSIGNMENT_MESSAGE } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { setUpSoloOuting as setUp, startOuting } from '../testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})

// The App Terrain hides « SOS » and « Partir en solo » without a Moyen, but the
// server keeps refusing both, with the message the app reads to say « Aucun moyen affecté. ».
describe('without a Moyen', () => {
	it('refuses the SOS and the Sortie en solo', async () => {
		const s = await setUp()
		await s.admin.assignment.unassign({ operationId: s.operation.id, userId: s.userId })
		const refusal = { code: 'FORBIDDEN', message: NO_ACTIVE_ASSIGNMENT_MESSAGE }

		await expect(s.crew.alert.raiseSos({ operationId: s.operation.id })).rejects.toMatchObject(
			refusal,
		)
		await expect(startOuting(s)).rejects.toMatchObject(refusal)
	})
})
