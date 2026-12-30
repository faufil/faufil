// dev-only seeding for the four numbers of the Vue d'ensemble: an open Operation with a fresh
// Moyen and a silent one, so the « sans position » line shows. Refuses to run under
// NODE_ENV=production.
import { assetPositions, auth, db, eq, organizations, pool, sessions } from '@faufil/db'
import { appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'

const createCaller = createCallerFactory(appRouter)

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-instance-stats refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()

	const ownerEmail = `e2e-instance-stats-owner-${suffix}@example.test`
	const ownerSignUp = await auth.api.signUpEmail({
		body: { email: ownerEmail, password: 'correct-horse-battery-staple', name: 'E2E Stats Owner' },
	})
	const [ownerSession] = await db
		.select()
		.from(sessions)
		.where(eq(sessions.userId, ownerSignUp.user.id))
	if (!ownerSession) throw new Error('no session row created by signUpEmail')
	const caller = createCaller({
		session: {
			session: ownerSession as unknown as Session,
			user: ownerSignUp.user as unknown as User,
		},
	})

	const org = await caller.organization.create({
		name: `E2E Stats Org ${suffix}`,
		tag: `E2E-ST-${suffix.slice(0, 6)}`,
	})
	// Backdated so the Organisations tuile's cumulative series shows a step
	// rather than a flat line at "today" alone.
	await db
		.update(organizations)
		.set({ createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000) })
		.where(eq(organizations.id, org.id))

	const operation = await caller.operation.create({
		name: `E2E Stats Op ${suffix}`,
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	await caller.operation.update({ id: operation.id, status: 'ACTIVE' })

	const [assetType] = await caller.assetType.list({ operationId: operation.id })
	if (!assetType) throw new Error('no assetType seeded for operation')
	const activeStatus = (await caller.assetStatus.list({ operationId: operation.id })).find(
		(status) => status.code === 'active',
	)
	if (!activeStatus) throw new Error('active status not seeded')

	// One fresh Asset, one silent one — the "Moyens avec position fraîche" tuile
	// (frais/total) and its "N Moyens muets" bottom line both need a genuine
	// partial split, not 100% or 0%.
	const freshAsset = await caller.asset.create({
		name: 'E2E Stats Fresh Asset',
		assetTypeId: assetType.id,
		organizationId: org.id,
		operationId: operation.id,
		statusId: activeStatus.id,
	})
	await db.insert(assetPositions).values({
		assetId: freshAsset.id,
		operationId: operation.id,
		lat: 45.19,
		lon: 5.72,
		accuracy: 10,
		lastCapturedAt: new Date(),
	})
	await caller.asset.create({
		name: 'E2E Stats Silent Asset',
		assetTypeId: assetType.id,
		organizationId: org.id,
		operationId: operation.id,
		statusId: activeStatus.id,
	})

	console.log(
		JSON.stringify({
			orgName: org.name,
			operationName: operation.name,
			freshAssetName: freshAsset.name,
		}),
	)
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exitCode = 1
	})
	.finally(async () => {
		await pool.end()
		process.exit(process.exitCode ?? 0)
	})
