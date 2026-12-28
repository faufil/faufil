// Better Auth's rate limiter is off by default outside NODE_ENV=production
// (see ./auth.ts's comment above AUTH_RATE_LIMIT_ENABLED), which is exactly what
// keeps every other *.test.ts file in this package safe: they all statically import
// the shared `auth` singleton and call its endpoints many times per file, well past
// any low threshold. This file needs the opposite — rate limiting genuinely enabled,
// with a small window/max it can exceed in a handful of calls — so the env vars are
// set *before* a dynamic import of ./auth: a static import would already have run
// the module's top-level `betterAuth(...)` call (which reads process.env once) ahead
// of any statement written earlier in this file, since ESM import declarations
// execute before the importing module's own code regardless of textual order.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

process.env.AUTH_RATE_LIMIT_ENABLED = 'true'
process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS = '60'
process.env.AUTH_RATE_LIMIT_MAX_REQUESTS = '3'

let auth: typeof import('./auth')['auth']
let pool: typeof import('./db')['pool']

beforeAll(async () => {
	;({ auth } = await import('./auth'))
	;({ pool } = await import('./db'))
})

function postAuthPath(path: string, body: unknown) {
	return auth.handler(
		new Request(`http://localhost:3002/api/auth${path}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		}),
	)
}

async function statusesAcrossAttempts(
	path: string,
	body: unknown,
	attempts: number,
): Promise<number[]> {
	const statuses: number[] = []
	for (let i = 0; i < attempts; i++) {
		statuses.push((await postAuthPath(path, body)).status)
	}
	return statuses
}

// AUTH_RATE_LIMIT_MAX_REQUESTS=3 above: the first 3 attempts on each path still reach
// the real handler (and succeed or fail on their own merits) — only the 4th is
// rejected by the limiter itself, before touching auth logic at all. Each path below
// gets its own rate-limit bucket (keyed by IP + path), so the three cases don't
// interfere with each other.
describe('rate limiting on login, password-reset requests and magic-link requests', () => {
	it('login: returns 429 once the configured max is exceeded within the window, 401 before that', async () => {
		const email = `rate-limit-login-${crypto.randomUUID()}@example.test`
		await auth.api.signUpEmail({
			body: { email, password: 'correct-horse-battery-staple', name: 'Rate Limit Test User' },
		})

		const statuses = await statusesAcrossAttempts(
			'/sign-in/email',
			{ email, password: 'not-the-right-password' },
			4,
		)

		expect(statuses).toEqual([401, 401, 401, 429])
	})

	it('password-reset requests: returns 429 once the configured max is exceeded within the window', async () => {
		const email = `rate-limit-reset-${crypto.randomUUID()}@example.test`

		const statuses = await statusesAcrossAttempts(
			'/request-password-reset',
			{ email, redirectTo: 'http://localhost:5173' },
			4,
		)

		expect(statuses).toEqual([200, 200, 200, 429])
	})

	it('magic-link requests: returns 429 once the configured max is exceeded within the window', async () => {
		const email = `rate-limit-magic-link-${crypto.randomUUID()}@example.test`

		const statuses = await statusesAcrossAttempts('/sign-in/magic-link', { email }, 4)

		expect(statuses).toEqual([200, 200, 200, 429])
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
