// dev-only seeding for the "Derniers comptes" e2e
// visual-comparison capture (against docs/design-refs/). The card
// shows the 4 most recently *created* accounts instance-wide — on the shared
// dev/test database (never reset, same rationale as
// seed-e2e-attention-signals.ts), concurrent specs and real signups keep
// creating newer users, so a plain "just signed up" timestamp wouldn't
// reliably rank these four as "most recent" forever. Backdating a session
// (like seed-e2e-org-adoption.ts backdates an Organization's `createdAt`)
// works for ranking something as the *oldest*; ranking something as
// *permanently* the newest calls for the opposite move — stamping
// `users.createdAt` into the future by a fixed offset added to `Date.now()`,
// so each future run of this script (today or in six months) still lands
// ahead of everything ordinarily created at real time. Refuses to run under
// NODE_ENV=production.
import { auth, db, eq, pool, sessions, users } from '@faufil/db'
import { appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'

const createCaller = createCallerFactory(appRouter)

const FUTURE_OFFSET_MS = 400 * 24 * 60 * 60 * 1000

async function signUpCaller(suffix: string, label: string) {
	const email = `e2e-recent-accounts-${suffix}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: label },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	const caller = createCaller({
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
	})
	return { caller, userId: signUp.user.id, sessionId: session.id, email }
}

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-recent-accounts refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()
	const now = Date.now()

	// "Sans Opération", orange — no Operation membership at all.
	const withoutOperation = await signUpCaller(`${suffix}-without-op`, 'E2E Sans Operation')

	// "Actif", green — a fresh session, right after signing up.
	const active = await signUpCaller(`${suffix}-active`, 'E2E Actif')
	const activeOrg = await active.caller.organization.create({
		name: `E2E Derniers Comptes Actif ${suffix}`,
		tag: `E2E-DA-${suffix.slice(0, 6)}`,
	})
	await active.caller.operation.create({
		name: `E2E Derniers Comptes Actif Op ${suffix}`,
		owningOrganizationId: activeOrg.id,
		type: 'REAL',
	})

	// "Inactif N j", orange — a session 4 days old (>= 3, < 15).
	const inactiveWarn = await signUpCaller(`${suffix}-inactive-warn`, 'E2E Inactif Orange')
	const inactiveWarnOrg = await inactiveWarn.caller.organization.create({
		name: `E2E Derniers Comptes Inactif Orange ${suffix}`,
		tag: `E2E-DW-${suffix.slice(0, 6)}`,
	})
	await inactiveWarn.caller.operation.create({
		name: `E2E Derniers Comptes Inactif Orange Op ${suffix}`,
		owningOrganizationId: inactiveWarnOrg.id,
		type: 'REAL',
	})
	await db
		.update(sessions)
		.set({ createdAt: new Date(now - 4 * 24 * 60 * 60 * 1000) })
		.where(eq(sessions.id, inactiveWarn.sessionId))

	// "Inactif N j", red — a session 16 days old (>= 15).
	const inactiveDanger = await signUpCaller(`${suffix}-inactive-danger`, 'E2E Inactif Rouge')
	const inactiveDangerOrg = await inactiveDanger.caller.organization.create({
		name: `E2E Derniers Comptes Inactif Rouge ${suffix}`,
		tag: `E2E-DR-${suffix.slice(0, 6)}`,
	})
	await inactiveDanger.caller.operation.create({
		name: `E2E Derniers Comptes Inactif Rouge Op ${suffix}`,
		owningOrganizationId: inactiveDangerOrg.id,
		type: 'REAL',
	})
	await db
		.update(sessions)
		.set({ createdAt: new Date(now - 16 * 24 * 60 * 60 * 1000) })
		.where(eq(sessions.id, inactiveDanger.sessionId))

	// Stamp `users.createdAt` into the future, most-recent-first in the card's
	// own display order (largest offset = top of the list).
	const accounts = [
		{ userId: withoutOperation.userId, offsetMs: 4_000 },
		{ userId: active.userId, offsetMs: 3_000 },
		{ userId: inactiveWarn.userId, offsetMs: 2_000 },
		{ userId: inactiveDanger.userId, offsetMs: 1_000 },
	]
	for (const account of accounts) {
		await db
			.update(users)
			.set({ createdAt: new Date(now + FUTURE_OFFSET_MS + account.offsetMs) })
			.where(eq(users.id, account.userId))
	}

	console.log(
		JSON.stringify({
			withoutOperationEmail: withoutOperation.email,
			activeEmail: active.email,
			inactiveWarnEmail: inactiveWarn.email,
			inactiveDangerEmail: inactiveDanger.email,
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
