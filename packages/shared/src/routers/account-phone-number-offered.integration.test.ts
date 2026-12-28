// « Mon numéro » shows in Mon compte only once one of the person's
// Operations has « SMS entre équipiers » on, and while it is not closed.
import { pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'
import { setUpSmsOperation } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

describe('account.phoneNumberOffered', () => {
	it('is false for someone in no Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		expect(await createCaller(ctx).account.phoneNumberOffered()).toBe(false)
	})

	it('follows « SMS entre équipiers » on an Operation the person belongs to', async () => {
		const { admin, crew, operation } = await setUpSmsOperation()
		expect(await crew.account.phoneNumberOffered()).toBe(false)

		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		expect(await crew.account.phoneNumberOffered()).toBe(true)
		expect(await admin.account.phoneNumberOffered()).toBe(true)

		await admin.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(await crew.account.phoneNumberOffered()).toBe(false)
	})

	it('ignores an Operation the person is not in', async () => {
		const { admin, operation } = await setUpSmsOperation()
		await admin.sms.updateTeamSettings({ operationId: operation.id, teammatesEnabled: true })
		const { ctx } = await signUpAndAuthenticate()
		expect(await createCaller(ctx).account.phoneNumberOffered()).toBe(false)
	})
})
