// dev-only seeding for the "Activité récente" e2e
// visual-comparison capture (against docs/design-refs/). The card
// shows the 6 most recent Instance Audit Log rows, instance-wide — on the
// shared dev/test database (never reset, same rationale as
// seed-e2e-recent-accounts.ts), real activity and concurrent specs keep
// writing newer audit rows, so a plain "just logged" timestamp wouldn't
// reliably rank these six as "most recent" forever. Same fix as
// seed-e2e-recent-accounts.ts: stamp `instance_audit_log.created_at` into the
// future by a fixed offset added to `Date.now()`, so each future run of this
// script still lands ahead of everything ordinarily logged at real time.
//
// Every generated name/e-mail below carries the run's own `suffix` — two
// concurrent Playwright workers (or two runs of this script minutes apart on
// the shared DB) must never produce byte-identical descriptions, or a
// `getByText` selector in the spec resolves to more than one element (this
// was a real flake caught by `--repeat-each=2` before this suffix was added).
//
// The 6 rows' *own* offsets are a handful of **milliseconds**, not seconds or
// minutes — deliberately negligible next to how far apart two real
// invocations of this script land (a network+DB round trip alone takes
// longer). A wider internal spread was tried first (up to 6 minutes, to keep
// `instanceManager.granted` reliably above `instanceManager.revoked` within
// one run) and immediately backfired: two runs of this script closer
// together than that spread — a Playwright retry, a `--repeat-each`
// iteration, or simply re-running it by hand while iterating — let an
// earlier run's *highest*-offset row permanently outrank a later run's
// *lowest*-offset row, so the later run's own bottom rows silently vanished
// from the top 6 ("element(s) not found", caught by
// `--repeat-each=3 --workers=1`). Collapsing the internal spread to a few ms
// makes each run's 6 rows occupy, for ranking purposes, a single instant —
// so `now` (the real wall-clock time of invocation) alone decides ordering
// between runs, and any run at all later than another supersedes it
// entirely, while the ms-level spread still fixes the display order within
// one run.
//
// Refuses to run under NODE_ENV=production.
import { auth, db, instanceAuditLog, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'

const FUTURE_OFFSET_MS = 400 * 24 * 60 * 60 * 1000

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('seed:e2e-recent-activity refuses to run with NODE_ENV=production.')
	}

	const suffix = crypto.randomUUID()
	const now = Date.now()
	const actorName = `E2E Instance Manager ${suffix.slice(0, 8)}`
	const targetEmail = `e2e-target-${suffix}@example.test`
	const inviteEmail = `e2e-invite-${suffix}@example.test`
	const orgName = `E2E Harbour ${suffix.slice(0, 8)}`
	const trackerName = `E2E Tracker ${suffix.slice(0, 8)}`

	const signUp = await auth.api.signUpEmail({
		body: {
			email: `e2e-recent-activity-${suffix}@example.test`,
			password: 'correct-horse-battery-staple',
			name: actorName,
		},
	})
	const actorUserId = signUp.user.id

	// One row per known code in recent-activity.ts's table, oldest-offset last
	// so the card's newest-first order matches this list top to bottom.
	// Descriptions mirror the shape the real call sites write (see
	// packages/shared/src/routers/instance-admin.ts and
	// packages/shared/src/routers/organization-provisioning-invite.ts) so the
	// screenshot shows the same phrasing production would.
	const entries = [
		{
			action: 'instanceManager.granted',
			targetType: 'user',
			targetId: crypto.randomUUID(),
			description: `Attribution du rôle Instance Manager à ${targetEmail}`,
			offsetMs: 5,
		},
		{
			action: 'organizationProvisioningInvite.created',
			targetType: 'organizationProvisioningInvite',
			targetId: crypto.randomUUID(),
			description: `Émission d'une invitation d'Organisation pour ${inviteEmail} (Tier free)`,
			offsetMs: 4,
		},
		{
			action: 'organizationProvisioningInvite.consumed',
			targetType: 'organizationProvisioningInvite',
			targetId: crypto.randomUUID(),
			description: `Organisation « ${orgName} » créée via lien d’invitation (${inviteEmail}).`,
			offsetMs: 3,
		},
		{
			action: 'tracker.rawFrames.viewed',
			targetType: 'tracker',
			targetId: crypto.randomUUID(),
			description: `Consultation des trames brutes de ${trackerName} (12/09 10h-14h)`,
			offsetMs: 2,
		},
		{
			action: 'positionHistory.purged',
			targetType: 'instance',
			targetId: null,
			description: `Purge de tout l'historique de position de l'instance (12 positions, 3 traces, 2 projections) [${suffix.slice(0, 8)}]`,
			offsetMs: 1,
		},
		{
			action: 'instanceManager.revoked',
			targetType: 'user',
			targetId: crypto.randomUUID(),
			description: `Retrait du rôle Instance Manager (user ${targetEmail})`,
			offsetMs: 0,
		},
	]

	for (const entry of entries) {
		await db.insert(instanceAuditLog).values({
			id: generateId(),
			actorUserId,
			action: entry.action,
			targetType: entry.targetType,
			targetId: entry.targetId,
			description: entry.description,
			metadata: null,
			createdAt: new Date(now + FUTURE_OFFSET_MS + entry.offsetMs),
		})
	}

	console.log(JSON.stringify({ actorName, targetEmail, inviteEmail, orgName, trackerName, suffix }))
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
