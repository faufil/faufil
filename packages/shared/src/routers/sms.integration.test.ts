import { and, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { waitFor } from '../testing/router-harness'
import { callerWithRole, setUpSmsOperation } from '../testing/sms-fixture'

afterAll(async () => {
	await pool.end()
})

const NUMBER = '+33612345678'

// The Operation's number for the team's SMS.
describe('sms.teamSettings', () => {
	it('is off and empty by default, and changed by an Admin only', async () => {
		const { admin, crew, operation, org } = await setUpSmsOperation()
		expect(await admin.sms.teamSettings({ operationId: operation.id })).toMatchObject({
			number: null,
			name: null,
			enabled: false,
		})

		const editor = await callerWithRole(operation.id, org.id, 'EDITOR')
		for (const caller of [editor, crew]) {
			await expect(caller.sms.teamSettings({ operationId: operation.id })).rejects.toMatchObject({
				code: 'FORBIDDEN',
			})
			await expect(
				caller.sms.updateTeamSettings({ operationId: operation.id, number: NUMBER }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}

		const saved = await admin.sms.updateTeamSettings({
			operationId: operation.id,
			number: NUMBER,
			name: 'PC Faufil',
			enabled: true,
		})
		expect(saved).toMatchObject({ number: NUMBER, name: 'PC Faufil', enabled: true })
	})

	it('refuses a number that is not in E.164 form', async () => {
		const { admin, operation } = await setUpSmsOperation()
		for (const number of ['06 12 34 56 78', '0612345678', '+33 6 12 34 56 78', '+999123']) {
			await expect(
				admin.sms.updateTeamSettings({ operationId: operation.id, number }),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
	})

	it('writes a Journal entry that does not cite the number', async () => {
		const { admin, operation } = await setUpSmsOperation()
		await admin.sms.updateTeamSettings({ operationId: operation.id, number: NUMBER, enabled: true })

		const entry = await waitFor(async () => {
			const [row] = await db
				.select()
				.from(logEntries)
				.where(
					and(
						eq(logEntries.operationId, operation.id),
						eq(logEntries.code, 'OPERATION_SETTINGS_CHANGED'),
					),
				)
			return row
		})
		expect(entry.content).toContain("Numéro pour les SMS de l'équipe : modifié.")
		expect(entry.content).toContain("SMS de l'équipe : activés.")
		expect(entry.content).not.toMatch(/612345678/)
	})
})

describe('field.missionContext teamSms', () => {
	it('gives the number only when the setting is on and the number filled', async () => {
		const { admin, crew, operation } = await setUpSmsOperation()
		const teamSms = async () =>
			(await crew.field.missionContext({ operationId: operation.id })).teamSms

		expect(await teamSms()).toBeNull()
		await admin.sms.updateTeamSettings({ operationId: operation.id, number: NUMBER, name: 'PC' })
		expect(await teamSms()).toBeNull()
		await admin.sms.updateTeamSettings({ operationId: operation.id, enabled: true })
		expect(await teamSms()).toEqual({ number: NUMBER, name: 'PC' })
		await admin.sms.updateTeamSettings({ operationId: operation.id, number: null })
		expect(await teamSms()).toBeNull()
	})
})
