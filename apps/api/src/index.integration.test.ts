import { pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

describe('apps/api mounting (Better Auth /api/auth/*, tRPC /trpc/*)', () => {
	it('still serves /health', async () => {
		const res = await app.request('/health')

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({
			status: 'ok',
			sha: expect.any(String),
			builtAt: expect.any(String),
		})
	})

	it('mounts Better Auth on /api/auth/* — unauthenticated get-session returns null, not a crash', async () => {
		const res = await app.request('/api/auth/get-session')

		expect(res.status).toBe(200)
		expect(await res.json()).toBeNull()
	})

	it('mounts the tRPC router on /trpc/* — an unknown procedure returns a clean tRPC error, not a 500', async () => {
		const res = await app.request('/trpc/doesNotExist')

		expect(res.status).toBe(404)
		const body = (await res.json()) as { error: { message: string } }
		expect(body.error.message).toMatch(/no.*procedure/i)
	})

	// The public self-serve signup route is closed in both tiers.
	it('blocks the public signup route POST /api/auth/sign-up/email with 403, before Better Auth sees it', async () => {
		const res = await app.request('/api/auth/sign-up/email', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				email: `blocked-${crypto.randomUUID()}@example.test`,
				password: 'correct-horse-battery-staple',
				name: 'Should Not Exist',
			}),
		})

		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'SIGNUP_DISABLED' })
	})

	// Regression: the block is scoped to sign-up only — sign-in still reaches Better
	// Auth (bad credentials there are rejected by it, never with our 403 sentinel).
	it('leaves other auth routes (sign-in) reaching Better Auth — only sign-up is blocked', async () => {
		const res = await app.request('/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				email: `nobody-${crypto.randomUUID()}@example.test`,
				password: 'wrong-password',
			}),
		})

		expect(res.status).not.toBe(403)
		const body = (await res.json().catch(() => ({}))) as { error?: string }
		expect(body.error).not.toBe('SIGNUP_DISABLED')
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise (same reason as
	// packages/db/src/auth.integration.test.ts).
	await pool.end()
})
