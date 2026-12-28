// dev-only seeding for the "Retours à traiter" e2e visual-comparison
// capture (against docs/design-refs/). The card shows the 4 oldest `new`
// Feedback rows instance-wide — on the shared dev/test database (never reset,
// same rationale as seed-e2e-attention-signals.ts), other runs keep adding their
// own `new` rows with a real `createdAt`. Backdating to just past the epoch,
// rather than a relative "N days ago" offset, is what actually guarantees these
// four land in the oldest-4 no matter how much history has accumulated —
// anything a real run could organically produce is decades newer. Refuses to
// run under NODE_ENV=production, same guard as every other seed:e2e-* script.
import { db, feedback, pool } from '@faufil/db'

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-feedback-triage refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()

	const bugFieldBody = `Seeded bug (field) by seed:e2e-feedback-triage (${suffix})`
	const bugCommandBody = `Seeded bug (command) by seed:e2e-feedback-triage (${suffix})`
	const ideaCommandBody = `Seeded idea (command) by seed:e2e-feedback-triage (${suffix})`
	const otherCommandBody = `Seeded other (command) by seed:e2e-feedback-triage (${suffix})`

	// Oldest first — the card's own display order.
	await db.insert(feedback).values([
		{
			id: crypto.randomUUID(),
			kind: 'bug',
			body: bugFieldBody,
			status: 'new',
			app: 'field',
			platform: 'android',
			osVersion: '14',
			appVersion: 'e2e-seed',
			locale: 'fr',
			submitterUserId: crypto.randomUUID(),
			submitterLabel: 'E2E Seed',
			createdAt: new Date(1_000),
		},
		{
			id: crypto.randomUUID(),
			kind: 'bug',
			body: bugCommandBody,
			status: 'new',
			app: 'command',
			platform: 'web',
			userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
			appVersion: 'e2e-seed',
			locale: 'fr',
			submitterUserId: crypto.randomUUID(),
			submitterLabel: 'E2E Seed',
			createdAt: new Date(2_000),
		},
		{
			id: crypto.randomUUID(),
			kind: 'idea',
			body: ideaCommandBody,
			status: 'new',
			app: 'command',
			platform: 'web',
			userAgent:
				'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
			appVersion: 'e2e-seed',
			locale: 'fr',
			submitterUserId: crypto.randomUUID(),
			submitterLabel: 'E2E Seed',
			createdAt: new Date(3_000),
		},
		{
			id: crypto.randomUUID(),
			kind: 'other',
			body: otherCommandBody,
			status: 'new',
			app: 'command',
			platform: 'web',
			userAgent:
				'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
			appVersion: 'e2e-seed',
			locale: 'fr',
			submitterUserId: crypto.randomUUID(),
			submitterLabel: 'E2E Seed',
			createdAt: new Date(4_000),
		},
	])

	console.log(JSON.stringify({ bugFieldBody, bugCommandBody, ideaCommandBody, otherCommandBody }))
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exitCode = 1
	})
	.finally(async () => {
		await pool.end()
		// Same one-shot-CLI reasoning as provision-e2e-user.ts — force exit once the
		// DB work is flushed rather than hang on a lingering handle.
		process.exit(process.exitCode ?? 0)
	})
