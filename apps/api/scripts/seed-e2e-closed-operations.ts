// dev-only seeding for the « Réglages » e2e capture (docs/design-refs/2280-parametrage,
// 08): four Operations of the given Organization, closed 60 days ago, so that going from 180 to
// 30 days announces four Operations. A backdated `closedAt` is out of reach of a UI-driven
// Playwright flow, same rationale as seed-e2e-org-adoption.ts. Refuses to run under
// NODE_ENV=production.
import { db, operations, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'

const DAY_MS = 24 * 60 * 60 * 1000

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-closed-operations refuses to run with NODE_ENV=production.')
	}
	const organizationId = process.argv[2]
	if (!organizationId) throw new Error('usage: seed:e2e-closed-operations <organizationId>')

	const closedAt = new Date(Date.now() - 60 * DAY_MS)
	await db.insert(operations).values(
		[1, 2, 3, 4].map((n) => ({
			id: generateId(),
			name: `Exercice clôturé ${n}`,
			type: 'TRAINING' as const,
			status: 'CLOSED' as const,
			owningOrganizationId: organizationId,
			activatedAt: closedAt,
			closedAt,
		})),
	)
	console.log(JSON.stringify({ organizationId, closed: 4 }))
}

main()
	.then(() => pool.end())
	.catch(async (error) => {
		console.error(error)
		await pool.end()
		process.exit(1)
	})
