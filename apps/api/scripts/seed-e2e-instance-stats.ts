// dev-only seeding for the "Tuiles" e2e visual-comparison
// capture (against docs/design-refs/). Same rationale as
// seed-e2e-org-adoption.ts: the hourly snapshot history the "Moyens frais"
// mini-courbe reads is out of reach of a UI-driven Playwright flow (no CronJob
// runs in dev), so this backdates a couple of `instance_stats_snapshots` rows
// directly. Refuses to run under NODE_ENV=production.
import {
	assetPositions,
	auth,
	db,
	eq,
	instanceStatsSnapshots,
	organizations,
	pool,
	sessions,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { appRouter, createCallerFactory, getInstanceStats } from '@faufil/shared'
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

	// Snapshots on several DIFFERENT days, with an increasing `assetsFresh` — the
	// "Moyens frais" series is day-bucketed (`computeMaxDailySeries`, one point
	// per day, max of that day's snapshots), so several same-day rows would
	// collapse into a single point and the sparkline would still reserve empty
	// space (the sparkline's own "fewer than two plottable points" rule). Spread across
	// distinct days gives it a real multi-point line, same shape as
	// 02-tuiles.png's own mini-courbe, rather than a single two-point stub.
	const stats = await getInstanceStats()
	const now = new Date()
	const DAY_MS = 24 * 60 * 60 * 1000
	await db.insert(instanceStatsSnapshots).values(
		[25, 16, 8, 0].map((daysAgo, index) => ({
			id: generateId(),
			capturedAt: new Date(now.getTime() - daysAgo * DAY_MS),
			usersTotal: stats.users.total,
			usersActive: stats.users.active,
			organizationsTotal: stats.organizations.total,
			organizationsFree: stats.organizations.byTier.FREE,
			organizationsPaid: stats.organizations.byTier.PAID,
			operationsPreparing: stats.operations.byStatus.PREPARING,
			operationsActive: stats.operations.byStatus.ACTIVE,
			operationsClosed: stats.operations.byStatus.CLOSED,
			assetsTotal: stats.assets.total + 2,
			assetsFresh: Math.max(0, stats.assets.fresh - 3 + index),
			sessionsOpen: stats.sessions.open,
		})),
	)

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
