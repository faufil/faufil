import { alerts, and, db, eq, logEntries, pool, users } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sendAlertEmails } from './alert-email'
import { ALERT_EMAIL_RETRY_DELAYS_MS, isPermanentEmailFailure } from './alert-email-retry'
import { signUpAndAuthenticate } from './testing/router-harness'
import { setUpSoloOuting } from './testing/solo-outing-fixture'

afterAll(async () => {
	await pool.end()
})
beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	vi.restoreAllMocks()
})

type Mail = { to: string; subject: string; html: string }

async function raisedSos() {
	const s = await setUpSoloOuting()
	const alert = await s.crew.alert.raiseSos({ operationId: s.operation.id })
	const [row] = await db
		.select()
		.from(logEntries)
		.where(and(eq(logEntries.operationId, s.operation.id), eq(logEntries.code, 'ALERT_RAISED')))
	if (!row) throw new Error('no ALERT_RAISED entry')
	const entry = {
		id: row.id,
		operationId: row.operationId,
		authorId: row.authorId,
		code: 'ALERT_RAISED' as const,
		level: row.level ?? '3',
		targetType: row.targetType,
		targetId: row.targetId,
	}
	const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, s.userId))
	if (!user) throw new Error('no user')
	return { ...s, alert, entry, email: user.email }
}

function smtpError(responseCode?: number) {
	return Object.assign(new Error('smtp'), responseCode ? { responseCode } : {})
}

// An Alerte e-mail is tried again after 30 s, 2 min and 10 min.
describe('Alerte e-mail retries', () => {
	it('arrives once when the mail server comes back after a minute', async () => {
		const s = await raisedSos()
		let clock = 0
		const delivered: Mail[] = []
		const waits: number[] = []
		await sendAlertEmails(
			s.entry,
			[s.userId],
			async (mail) => {
				// Down for the first minute.
				if (clock < 60_000) throw Object.assign(new Error('connect'), { code: 'ECONNECTION' })
				delivered.push(mail)
			},
			{
				wait: async (ms) => {
					waits.push(ms)
					clock += ms
				},
			},
		)

		expect(delivered.map((mail) => mail.to)).toEqual([s.email])
		expect(waits).toEqual([30_000, 120_000])
	})

	it('gives up after three more tries', async () => {
		const s = await raisedSos()
		const send = vi.fn(() => Promise.reject(smtpError()))
		const waits: number[] = []
		await sendAlertEmails(s.entry, [s.userId], send, { wait: async (ms) => void waits.push(ms) })

		expect(send).toHaveBeenCalledTimes(1 + ALERT_EMAIL_RETRY_DELAYS_MS.length)
		expect(waits).toEqual([...ALERT_EMAIL_RETRY_DELAYS_MS])
	})

	it('sends nothing more once the Alerte is taken in charge before the next try', async () => {
		const s = await raisedSos()
		const send = vi.fn(() => Promise.reject(smtpError()))
		await sendAlertEmails(s.entry, [s.userId], send, {
			wait: async () => {
				await db.update(alerts).set({ state: 'acknowledged' }).where(eq(alerts.id, s.alert.id))
			},
		})

		expect(send).toHaveBeenCalledTimes(1)
	})

	it('sends nothing more once the Alerte is closed before the next try', async () => {
		const s = await raisedSos()
		const send = vi.fn(() => Promise.reject(smtpError()))
		await sendAlertEmails(s.entry, [s.userId], send, {
			wait: async () => {
				await db.update(alerts).set({ state: 'closed' }).where(eq(alerts.id, s.alert.id))
			},
		})

		expect(send).toHaveBeenCalledTimes(1)
	})

	it('does not try again when the server refuses the address for good', async () => {
		const s = await raisedSos()
		const send = vi.fn(() => Promise.reject(smtpError(550)))
		const wait = vi.fn(async () => {})
		await sendAlertEmails(s.entry, [s.userId], send, { wait })

		expect(send).toHaveBeenCalledTimes(1)
		expect(wait).not.toHaveBeenCalled()
	})

	it('a failing recipient does not delay the others', async () => {
		const s = await raisedSos()
		const other = await signUpAndAuthenticate()
		const [otherUser] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, other.userId))
		const delivered: string[] = []
		let retryPending = () => {}
		const firstRetryWaiting = new Promise<void>((resolve) => {
			retryPending = resolve
		})
		void sendAlertEmails(
			s.entry,
			[s.userId, other.userId],
			async (mail) => {
				if (mail.to === s.email) throw smtpError()
				delivered.push(mail.to)
			},
			{
				// The failing recipient's retry stays pending for the whole check.
				wait: () => {
					retryPending()
					return new Promise(() => {})
				},
			},
		)
		await firstRetryWaiting
		await vi.waitFor(() => expect(delivered).toEqual([otherUser?.email]))
	})
})

describe('isPermanentEmailFailure', () => {
	it('is true for an SMTP 5xx, false for a 4xx or a connection error', () => {
		expect(isPermanentEmailFailure(smtpError(550))).toBe(true)
		expect(isPermanentEmailFailure(smtpError(451))).toBe(false)
		expect(isPermanentEmailFailure(Object.assign(new Error('x'), { code: 'ECONNECTION' }))).toBe(
			false,
		)
		expect(isPermanentEmailFailure('nope')).toBe(false)
	})
})
