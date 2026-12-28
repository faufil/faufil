// dev-only seeding for the "Adoption par Organisation" e2e
// visual-comparison capture (against docs/design-refs/). Same rationale
// as seed-e2e-attention-signals.ts: several of these states (a backdated
// `createdAt`, a stale Asset position) are out of reach of a UI-driven
// Playwright flow, or would duplicate other specs' own long setup for a single
// screenshot. Refuses to run under NODE_ENV=production.
import { assetPositions, auth, db, eq, logEntries, organizations, pool, sessions } from '@faufil/db'
import { appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'

const createCaller = createCallerFactory(appRouter)

async function signUpCaller(suffix: string, label: string) {
	const email = `e2e-org-adoption-${suffix}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: label },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	return createCaller({
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
	})
}

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-org-adoption refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()

	// Rule 1 — no Operation at all, created well past the 14-day threshold: "Jamais
	// utilisée depuis la création", red.
	const neverUsedCaller = await signUpCaller(`${suffix}-never-used`, 'E2E Never Used Owner')
	const neverUsedOrg = await neverUsedCaller.organization.create({
		name: `E2E Jamais Utilisée ${suffix}`,
		tag: `E2E-NU-${suffix.slice(0, 6)}`,
	})
	await db
		.update(organizations)
		.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
		.where(eq(organizations.id, neverUsedOrg.id))

	// Rule 2 — no Operation, created recently: "Démarrage incomplet", orange.
	const incompleteCaller = await signUpCaller(`${suffix}-incomplete`, 'E2E Incomplete Start Owner')
	const incompleteOrg = await incompleteCaller.organization.create({
		name: `E2E Démarrage Incomplet ${suffix}`,
		tag: `E2E-IS-${suffix.slice(0, 6)}`,
		tier: 'FREE',
	})

	// Rule 3 — an ACTIVE Operation, fewer than half its Assets fresh: "Moyens
	// majoritairement muets", orange.
	const silentAssetsCaller = await signUpCaller(
		`${suffix}-silent-assets`,
		'E2E Silent Assets Owner',
	)
	const silentAssetsOrg = await silentAssetsCaller.organization.create({
		name: `E2E Moyens Muets ${suffix}`,
		tag: `E2E-MA-${suffix.slice(0, 6)}`,
		tier: 'PAID',
	})
	const silentOperation = await silentAssetsCaller.operation.create({
		name: `E2E Moyens Muets Op ${suffix}`,
		owningOrganizationId: silentAssetsOrg.id,
		type: 'REAL',
	})
	const [silentAssetType] = await silentAssetsCaller.assetType.list({
		operationId: silentOperation.id,
	})
	if (!silentAssetType) throw new Error('no assetType seeded for operation')
	const silentActiveStatus = (
		await silentAssetsCaller.assetStatus.list({ operationId: silentOperation.id })
	).find((status) => status.code === 'active')
	if (!silentActiveStatus) throw new Error('active status not seeded')
	// Two Assets, neither ever reporting a position — both count toward
	// totalAssets, neither toward freshAssets (0/2 < 50%).
	await silentAssetsCaller.asset.create({
		name: 'E2E Silent Asset 1',
		assetTypeId: silentAssetType.id,
		organizationId: silentAssetsOrg.id,
		operationId: silentOperation.id,
		statusId: silentActiveStatus.id,
	})
	await silentAssetsCaller.asset.create({
		name: 'E2E Silent Asset 2',
		assetTypeId: silentAssetType.id,
		organizationId: silentAssetsOrg.id,
		operationId: silentOperation.id,
		statusId: silentActiveStatus.id,
	})
	await silentAssetsCaller.operation.update({ id: silentOperation.id, status: 'ACTIVE' })

	// Rule 4 — an ACTIVE Operation, at least half its Assets fresh: "Active,
	// Opération ouverte", green.
	const activeCaller = await signUpCaller(`${suffix}-active`, 'E2E Active In Progress Owner')
	const activeOrg = await activeCaller.organization.create({
		name: `E2E Opération En Cours ${suffix}`,
		tag: `E2E-AC-${suffix.slice(0, 6)}`,
		tier: 'PAID',
	})
	const activeOperation = await activeCaller.operation.create({
		name: `E2E Opération En Cours Op ${suffix}`,
		owningOrganizationId: activeOrg.id,
		type: 'REAL',
	})
	const [activeAssetType] = await activeCaller.assetType.list({ operationId: activeOperation.id })
	if (!activeAssetType) throw new Error('no assetType seeded for operation')
	const activeStatus = (
		await activeCaller.assetStatus.list({ operationId: activeOperation.id })
	).find((status) => status.code === 'active')
	if (!activeStatus) throw new Error('active status not seeded')
	const activeAsset = await activeCaller.asset.create({
		name: 'E2E Fresh Asset',
		assetTypeId: activeAssetType.id,
		organizationId: activeOrg.id,
		operationId: activeOperation.id,
		statusId: activeStatus.id,
	})
	await db.insert(assetPositions).values({
		assetId: activeAsset.id,
		operationId: activeOperation.id,
		lat: 45.19,
		lon: 5.72,
		accuracy: 10,
		lastCapturedAt: new Date(),
	})
	await activeCaller.operation.update({ id: activeOperation.id, status: 'ACTIVE' })

	// Rule 6 — no ACTIVE Operation, last activity under 24h: "Active, usage
	// quotidien", green.
	const dailyCaller = await signUpCaller(`${suffix}-daily`, 'E2E Active Daily Owner')
	const dailyOrg = await dailyCaller.organization.create({
		name: `E2E Usage Quotidien ${suffix}`,
		tag: `E2E-AD-${suffix.slice(0, 6)}`,
		tier: 'FREE',
	})
	const dailyOperation = await dailyCaller.operation.create({
		name: `E2E Usage Quotidien Op ${suffix}`,
		owningOrganizationId: dailyOrg.id,
		type: 'REAL',
	})
	await db.insert(logEntries).values({
		id: crypto.randomUUID(),
		operationId: dailyOperation.id,
		kind: 'manual',
		content: 'Seeded by seed:e2e-org-adoption',
		visibility: 'OPERATION',
		createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
	})

	console.log(
		JSON.stringify({
			neverUsedOrgName: neverUsedOrg.name,
			incompleteOrgName: incompleteOrg.name,
			silentAssetsOrgName: silentAssetsOrg.name,
			activeOrgName: activeOrg.name,
			activeOrgId: activeOrg.id,
			dailyOrgName: dailyOrg.name,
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
