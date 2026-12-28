import { db, pool, userPhoneNumbers } from '@faufil/db'
import { signUpAndAuthenticate } from '@faufil/shared/src/testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { profileJson } from './profile'

afterAll(async () => {
	await pool.end()
})

// « Mes données » gives the person's own number and its sharing, never another's.
describe('profil.json phone number', () => {
	it("has the person's own number and whether she shares it", async () => {
		const { userId: me } = await signUpAndAuthenticate()
		const { userId: other } = await signUpAndAuthenticate()
		await db.insert(userPhoneNumbers).values([
			{ userId: me, phoneNumber: '+33612345678', shared: true },
			{ userId: other, phoneNumber: '+33698765432', shared: true },
		])

		const profile = await profileJson(me)
		expect(JSON.parse(profile ?? '{}')).toMatchObject({
			numeroDeTelephone: '+33612345678',
			numeroPartage: true,
		})
		expect(profile).not.toContain('+33698765432')
	})

	it('says there is no number when she never gave one', async () => {
		const { userId } = await signUpAndAuthenticate()
		expect(JSON.parse((await profileJson(userId)) ?? '{}')).toMatchObject({
			numeroDeTelephone: null,
			numeroPartage: false,
		})
	})
})
