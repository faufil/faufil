import { db, eq, pool, waitlistSignups } from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { app } from './index'
import { notification, rateLimited } from './waitlist'

async function post(body: unknown, xForwardedFor = '203.0.113.1') {
	return app.request('/api/waitlist', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'x-forwarded-for': xForwardedFor },
		body: JSON.stringify(body),
	})
}

// The rate limiter is a module-level singleton (persists for the process lifetime, see
// rate-limit.ts) — reset it before every test so none of these tests' request counts
// leak into another's budget, independent of run order.
beforeEach(() => {
	rateLimited.reset()
})

describe('POST /api/waitlist', () => {
	it('rejects a malformed email (400)', async () => {
		const res = await post({ email: 'not-an-email', locale: 'fr' })

		expect(res.status).toBe(400)
		expect(await res.json()).toEqual({ error: 'INVALID_EMAIL' })
	})

	it('stores a new signup and returns ok', async () => {
		const email = `waitlist-test-${crypto.randomUUID()}@example.test`

		const res = await post({ email, locale: 'en' })

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ ok: true })

		const [row] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(row).toMatchObject({ email, locale: 'en' })
	})

	it('is idempotent on a duplicate email — same success response, no second row', async () => {
		const email = `waitlist-test-${crypto.randomUUID()}@example.test`

		await post({ email, locale: 'fr' })
		const res = await post({ email, locale: 'fr' })

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ ok: true })

		const rows = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(rows).toHaveLength(1)
	})

	it('stores which of the two landing-page buttons was used', async () => {
		const demo = `waitlist-test-${crypto.randomUUID()}@example.test`
		const list = `waitlist-test-${crypto.randomUUID()}@example.test`

		await post({ email: demo, locale: 'fr', intent: 'demo' })
		await post({ email: list, locale: 'fr', intent: 'waitlist' })

		const [demoRow] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, demo))
		const [listRow] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, list))
		expect(demoRow.intent).toBe('demo')
		expect(listRow.intent).toBe('waitlist')
	})

	it('falls back to waitlist when intent is missing or unrecognised — never invents a demo request', async () => {
		const missing = `waitlist-test-${crypto.randomUUID()}@example.test`
		const garbage = `waitlist-test-${crypto.randomUUID()}@example.test`

		await post({ email: missing, locale: 'fr' })
		await post({ email: garbage, locale: 'fr', intent: 'DEMO!!' })

		const [a] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, missing))
		const [b] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, garbage))
		expect(a.intent).toBe('waitlist')
		expect(b.intent).toBe('waitlist')
	})

	it('promotes an existing waitlist signup to demo when they come back and ask', async () => {
		const email = `waitlist-test-${crypto.randomUUID()}@example.test`

		await post({ email, locale: 'fr', intent: 'waitlist' })
		const res = await post({ email, locale: 'fr', intent: 'demo' })

		expect(res.status).toBe(200)
		const rows = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(rows).toHaveLength(1)
		expect(rows[0].intent).toBe('demo')
	})

	it('promotes a signup predating the intent column — the null is not treated as already-demo', async () => {
		const email = `waitlist-test-${crypto.randomUUID()}@example.test`
		// What a row written before the intent column looks like: no intent at all.
		await db.insert(waitlistSignups).values({ id: crypto.randomUUID(), email, locale: 'fr' })

		await post({ email, locale: 'fr', intent: 'demo' })

		const [row] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(row.intent).toBe('demo')
	})

	it('never demotes a demo request back to waitlist', async () => {
		const email = `waitlist-test-${crypto.randomUUID()}@example.test`

		await post({ email, locale: 'fr', intent: 'demo' })
		await post({ email, locale: 'fr', intent: 'waitlist' })

		const [row] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		expect(row.intent).toBe('demo')
	})

	it('lowercases and trims the email before storing', async () => {
		const email = `Waitlist-Test-${crypto.randomUUID()}@Example.test`

		await post({ email: `  ${email}  `, locale: 'fr' })

		const rows = await db
			.select()
			.from(waitlistSignups)
			.where(eq(waitlistSignups.email, email.toLowerCase()))
		expect(rows).toHaveLength(1)
	})
})

describe('waitlist notification copy', () => {
	it('announces a demo request and a waitlist join differently', () => {
		const demo = notification('a@example.test', 'fr', 'demo', false)
		const list = notification('a@example.test', 'fr', 'waitlist', false)

		expect(demo.subject).toBe('Demande de démo Faufil')
		expect(demo.html).toContain('demande une démo')
		expect(list.subject).toBe('Nouvelle inscription liste d’attente Faufil')
		expect(list.html).toContain("rejoindre la liste d'attente")
	})

	it('says so when the demo request came from someone already on the list', () => {
		const promoted = notification('a@example.test', 'fr', 'demo', true)

		expect(promoted.subject).toBe('Demande de démo Faufil')
		expect(promoted.html).toContain("déjà sur la liste d'attente")
	})
})

describe('POST /api/waitlist — rate limiting', () => {
	it('allows 5 requests from the same IP, rejects the 6th with 429', async () => {
		const ip = '203.0.113.55'

		for (let i = 0; i < 5; i++) {
			const res = await post({ email: `waitlist-rl-${crypto.randomUUID()}@example.test` }, ip)
			expect(res.status).toBe(200)
		}

		const res = await post({ email: `waitlist-rl-${crypto.randomUUID()}@example.test` }, ip)
		expect(res.status).toBe(429)
		expect(await res.json()).toEqual({ error: 'RATE_LIMITED' })
	})

	it('tracks distinct IPs independently — one exhausting its budget does not affect another', async () => {
		const ipA = '203.0.113.10'
		const ipB = '203.0.113.20'

		for (let i = 0; i < 5; i++) {
			await post({ email: `waitlist-rl-${crypto.randomUUID()}@example.test` }, ipA)
		}
		expect(
			(await post({ email: `waitlist-rl-${crypto.randomUUID()}@example.test` }, ipA)).status,
		).toBe(429)

		const res = await post({ email: `waitlist-rl-${crypto.randomUUID()}@example.test` }, ipB)
		expect(res.status).toBe(200)
	})

	it('rate-limits before validating the email — an invalid-email spam burst still gets capped', async () => {
		const ip = '203.0.113.99'

		for (let i = 0; i < 5; i++) {
			await post({ email: 'not-an-email' }, ip)
		}

		const res = await post({ email: 'not-an-email' }, ip)
		expect(res.status).toBe(429)
	})

	// The proxy (Traefik, Caddy) appends the address it saw last. A client that writes
	// a new address of its own in front each time stays on the same budget.
	it('keeps counting when the client puts a different address in front each time', async () => {
		const realIp = '203.0.113.30'
		for (let i = 0; i < 5; i++) {
			const res = await post(
				{ email: `waitlist-rl-${crypto.randomUUID()}@example.test` },
				`198.51.100.${i}, ${realIp}`,
			)
			expect(res.status).toBe(200)
		}

		const res = await post(
			{ email: `waitlist-rl-${crypto.randomUUID()}@example.test` },
			`198.51.100.99, ${realIp}`,
		)
		expect(res.status).toBe(429)
	})
})

afterAll(async () => {
	await pool.end()
})
