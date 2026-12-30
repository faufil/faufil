import { db, linkedBeacons, operations, pool } from '@faufil/db'
import { signUpAndAuthenticate } from '@faufil/shared/src/testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import { devicesJson } from './profile'

afterAll(async () => {
	await pool.end()
})

describe('appareils-et-sessions.json linked beacons', () => {
	it("lists the person's own declared beacon, never another's", async () => {
		const { userId: me } = await signUpAndAuthenticate()
		const { userId: other } = await signUpAndAuthenticate()
		const operationId = crypto.randomUUID()
		await db.insert(operations).values({ id: operationId, name: 'Crue de la Loire', type: 'REAL' })
		const base = { operationId, type: 'meshcore', channelOk: true, connected: true }
		await db.insert(linkedBeacons).values([
			{
				...base,
				id: crypto.randomUUID(),
				userId: me,
				phoneId: 'p1',
				name: 'Balise A',
				reportedAt: new Date(),
				batteryPercent: 60,
			},
			{
				...base,
				id: crypto.randomUUID(),
				userId: other,
				phoneId: 'p2',
				name: 'Balise B',
				reportedAt: new Date(),
			},
		])

		const devices = await devicesJson(me)
		expect(JSON.parse(devices).balisesReliees).toMatchObject([
			{
				operation: 'Crue de la Loire',
				type: 'meshcore',
				nom: 'Balise A',
				batterie: 60,
				reliee: true,
			},
		])
		expect(devices).not.toContain('Balise B')
	})
})
