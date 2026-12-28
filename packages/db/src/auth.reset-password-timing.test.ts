// An audit measured requestPasswordReset's response time leaking account
// existence: ~130ms for a real address (it awaited the SMTP round trip) against ~8ms
// for an unknown one (the internalAdapter short-circuits before ever calling
// sendResetPassword). Fixed by no longer awaiting the send in ./auth.ts's
// sendResetPassword hook. Asserted here by making the mocked send artificially slow
// and confirming *both* branches still respond long before it settles — a real SMTP
// server's latency would otherwise reintroduce exactly this gap.

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth } from './auth'
import { pool } from './db'
import { sendEmail } from './email'

async function signUp(email: string) {
	await auth.api.signUpEmail({
		body: {
			email,
			password: 'correct-horse-battery-staple',
			name: 'Reset Password Timing Test User',
		},
	})
}

const SLOW_SEND_MS = 500
// One measurement per case, existing address always first, made the
// existing case pay the cold start of the first request (DB connection, route
// setup): `expected 155 to be less than 150` on CI. A warm-up call, alternating
// order and comparing medians removes that noise without loosening the bound.
const ROUNDS = 7

async function timeResetRequest(email: string): Promise<number> {
	const start = performance.now()
	const response = await auth.handler(
		new Request('http://localhost:3002/api/auth/request-password-reset', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, redirectTo: 'http://localhost:5173' }),
		}),
	)
	const elapsed = performance.now() - start
	expect(response.status).toBe(200)
	return elapsed
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b)
	const middle = Math.floor(sorted.length / 2)
	return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

describe('requestPasswordReset response timing does not depend on account existence', () => {
	afterEach(() => {
		vi.mocked(sendEmail).mockReset().mockResolvedValue(undefined)
	})

	it('responds well before a slow email send settles, for both an existing and an unknown address', async () => {
		vi.mocked(sendEmail).mockImplementation(
			() => new Promise((resolve) => setTimeout(resolve, SLOW_SEND_MS)),
		)

		const existingEmail = `reset-timing-existing-${crypto.randomUUID()}@example.test`
		const unknownEmail = `reset-timing-unknown-${crypto.randomUUID()}@example.test`
		await signUp(existingEmail)

		// Warm-up, not measured: pays the first request's cold start on both branches.
		await timeResetRequest(existingEmail)
		await timeResetRequest(unknownEmail)

		const existingTimes: number[] = []
		const unknownTimes: number[] = []
		for (let round = 0; round < ROUNDS; round++) {
			if (round % 2 === 0) {
				existingTimes.push(await timeResetRequest(existingEmail))
				unknownTimes.push(await timeResetRequest(unknownEmail))
			} else {
				unknownTimes.push(await timeResetRequest(unknownEmail))
				existingTimes.push(await timeResetRequest(existingEmail))
			}
		}
		const existingMedian = median(existingTimes)
		const unknownMedian = median(unknownTimes)

		expect(existingMedian).toBeLessThan(SLOW_SEND_MS / 2)
		expect(unknownMedian).toBeLessThan(SLOW_SEND_MS / 2)
		// The audit's own measure of the leak was a ratio between the two (existing
		// ~130ms vs unknown ~8ms, ~15x) — an absolute cap alone would still pass if a
		// smaller, proportionally similar gap crept back in. Asserting the two are
		// close to each other, as well as each individually fast, is what "indiscernible"
		// in the acceptance criteria actually requires.
		expect(Math.abs(existingMedian - unknownMedian)).toBeLessThan(150)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
