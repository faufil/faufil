// dev-only seeding for the "À traiter" e2e visual-comparison
// capture (against docs/design-refs/). Every signal here needs state
// Playwright's own UI-driven helpers either cannot reach at all (a backdated
// timestamp, an already-expired invite) or could only reach through a long,
// map-interaction-heavy setup (an Asset placed and assigned) that would
// duplicate `asset-context-menu.spec.ts`'s own flow for a single capture. Same
// rationale as provision-e2e-user.ts: this is a CLI with real DB access,
// invoked by the Playwright process via child_process, not a new HTTP
// surface. Refuses to run under NODE_ENV=production.
import {
	auth,
	db,
	eq,
	feedback,
	organizationProvisioningInvites,
	organizations,
	pool,
	sessions,
	users,
} from '@faufil/db'
import { appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'

const createCaller = createCallerFactory(appRouter)

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-attention-signals refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()

	// silentTrackers — an Organization + an ACTIVE Operation + an Asset + a User
	// assigned to it, which never sends a position. "Never received" already
	// reads as `silent` (freshnessTier's own null handling), so simply not
	// reporting a frame is enough — no fake stale timestamp needed.
	const silentOrgOwnerEmail = `e2e-silent-tracker-owner-${suffix}@example.test`
	const silentOrgOwnerSignUp = await auth.api.signUpEmail({
		body: {
			email: silentOrgOwnerEmail,
			password: 'correct-horse-battery-staple',
			name: 'E2E Silent Tracker Owner',
		},
	})
	const [silentOrgOwnerSession] = await db
		.select()
		.from(sessions)
		.where(eq(sessions.userId, silentOrgOwnerSignUp.user.id))
	if (!silentOrgOwnerSession) throw new Error('no session row created by signUpEmail')
	const silentCaller = createCaller({
		session: {
			session: silentOrgOwnerSession as unknown as Session,
			user: silentOrgOwnerSignUp.user as unknown as User,
		},
	})
	const silentOrg = await silentCaller.organization.create({
		name: `E2E Silent Org ${suffix}`,
		tag: `E2E-SIL-${suffix.slice(0, 8)}`,
	})
	const silentOperationName = `E2E Silent Op ${suffix}`
	const silentOperation = await silentCaller.operation.create({
		name: silentOperationName,
		owningOrganizationId: silentOrg.id,
		type: 'REAL',
	})
	const silentStatuses = await silentCaller.assetStatus.list({ operationId: silentOperation.id })
	const silentActiveStatus = silentStatuses.find((status) => status.code === 'active')
	if (!silentActiveStatus) throw new Error('active status not seeded')
	const [silentAssetType] = await silentCaller.assetType.list({ operationId: silentOperation.id })
	if (!silentAssetType) throw new Error('no assetType seeded for operation')
	const silentAsset = await silentCaller.asset.create({
		name: 'E2E Silent Asset',
		assetTypeId: silentAssetType.id,
		organizationId: silentOrg.id,
		operationId: silentOperation.id,
		statusId: silentActiveStatus.id,
	})
	await silentCaller.assignment.assign({
		operationId: silentOperation.id,
		userId: silentOrgOwnerSignUp.user.id,
		assetId: silentAsset.id,
	})
	await silentCaller.operation.update({ id: silentOperation.id, status: 'ACTIVE' })

	// expiredOrgInvites — expired as close to "now" as possible so it wins
	// `mostRecentInvite` over whatever the shared dev/test database already
	// holds (see instance-attention-signals.integration.test.ts's own comment).
	const expiredInviteEmail = `e2e-expired-invite-${suffix}@example.test`
	await db.insert(organizationProvisioningInvites).values({
		id: crypto.randomUUID(),
		email: expiredInviteEmail,
		tier: 'PAID',
		expiresAt: new Date(Date.now() - 1),
	})

	// untreatedFeedback
	await db.insert(feedback).values({
		id: crypto.randomUUID(),
		kind: 'bug',
		body: `Seeded by seed:e2e-attention-signals (${suffix})`,
		status: 'new',
		app: 'command',
		platform: 'web',
		appVersion: 'e2e-seed',
		locale: 'fr',
		submitterUserId: crypto.randomUUID(),
		submitterLabel: 'E2E Seed',
	})

	// orgsWithoutOperation — a real Organization (via the tRPC caller, so it
	// carries a real Better Auth org + creator membership), backdated past the
	// 14-day threshold, with no Operation ever created under it.
	const orgOwnerEmail = `e2e-org-without-op-owner-${suffix}@example.test`
	const orgOwnerSignUp = await auth.api.signUpEmail({
		body: { email: orgOwnerEmail, password: 'correct-horse-battery-staple', name: 'E2E Org Owner' },
	})
	const [orgOwnerSession] = await db
		.select()
		.from(sessions)
		.where(eq(sessions.userId, orgOwnerSignUp.user.id))
	if (!orgOwnerSession) throw new Error('no session row created by signUpEmail')
	const orgCaller = createCaller({
		session: {
			session: orgOwnerSession as unknown as Session,
			user: orgOwnerSignUp.user as unknown as User,
		},
	})
	const orgWithoutOperationName = `E2E Sans Opération ${suffix}`
	const org = await orgCaller.organization.create({
		name: orgWithoutOperationName,
		tag: `E2E-NOOP-${suffix.slice(0, 8)}`,
	})
	await db
		.update(organizations)
		.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
		.where(eq(organizations.id, org.id))

	// inactiveUsers — a verified User whose only session is well past the
	// 15-day threshold. No identifying detail is ever rendered for this
	// signal, so nothing about this user needs to come back out.
	const inactiveUserEmail = `e2e-inactive-user-${suffix}@example.test`
	const inactiveSignUp = await auth.api.signUpEmail({
		body: {
			email: inactiveUserEmail,
			password: 'correct-horse-battery-staple',
			name: 'E2E Inactive User',
		},
	})
	await db.update(users).set({ emailVerified: true }).where(eq(users.id, inactiveSignUp.user.id))
	await db
		.update(sessions)
		.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
		.where(eq(sessions.userId, inactiveSignUp.user.id))

	console.log(
		JSON.stringify({
			silentOperationName,
			expiredInviteEmail,
			orgWithoutOperationName,
			orgWithoutOperationId: org.id,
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
		// Same one-shot-CLI reasoning as provision-e2e-user.ts — force exit once the
		// DB work is flushed rather than hang on a lingering handle.
		process.exit(process.exitCode ?? 0)
	})
