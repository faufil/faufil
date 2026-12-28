// dev-only e2e user provisioning.
//
// The public sign-up route is 403, so App PC's Playwright suite can no
// longer create its per-test user over HTTP. This script creates one server-side via the
// same Better Auth primitive the integration tests use (`auth.api.signUpEmail`, in-process,
// direct DB) — with a *known* password, so the helper can then log in through the app UI.
//
// It's a CLI, invoked by apps/command/e2e/test-helpers.ts via child_process: no new HTTP
// surface, so there is nothing that can leak the closed sign-up in production, which is its purpose.
// As belt-and-braces it also refuses to run under NODE_ENV=production.
//
// The user is provisioned as an Instance Manager, which is what grants App PC "command
// access" (operationMember.commandAccess) without it, login now redirects to
// /no-command-access (a gate added after these specs were written). It was switched
// from "ADMIN of a fresh Organization" to Instance Manager specifically so a freshly
// provisioned e2e user starts with **zero** Organizations — matching what the App PC
// Organizations screen now does for a zero-Organization member (stays on the list,
// empty), rather than a one-Organization member (redirected straight in, skipping the
// list): every existing spec's `createOrgAndEnter`-style flow assumes it's creating the
// account's *first* Organization through the UI. Instance Manager is one of
// commandAccess's three independent doors (operation-member.ts), unrelated to Organization
// membership, so it opens App PC without granting one.
import { auth, db, instanceManagers, pool } from '@faufil/db'

function parseArgs(argv: string[]): Map<string, string> {
	const values = new Map<string, string>()
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]
		if (!arg?.startsWith('--')) continue
		const body = arg.slice(2)
		const eq = body.indexOf('=')
		if (eq !== -1) {
			values.set(body.slice(0, eq), body.slice(eq + 1))
		} else {
			const next = argv[i + 1]
			if (next !== undefined && !next.startsWith('--')) {
				values.set(body, next)
				i++
			}
		}
	}
	return values
}

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') {
		throw new Error('provision:e2e-user refuses to run with NODE_ENV=production.')
	}

	const args = parseArgs(process.argv.slice(2))
	const email = args.get('email')
	const password = args.get('password')
	const name = args.get('name') ?? 'E2E Test User'

	if (!email || !password) {
		throw new Error(
			'Usage: provision:e2e-user --email <email> --password <password> [--name <name>]',
		)
	}

	const signUp = await auth.api.signUpEmail({ body: { email, password, name } })

	// Grant command access via the Instance Manager door — see the module comment for why
	// this, and not an Organization, is what an e2e user starts with.
	await db.insert(instanceManagers).values({ userId: signUp.user.id })

	console.log(`provisioned e2e user ${email} (Instance Manager)`)
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : String(error))
		process.exitCode = 1
	})
	.finally(async () => {
		await pool.end()
		// Force exit once the DB work is flushed — Better Auth/db internals can leave
		// something (a timer, an open handle) alive past `pool.end()`, so this one-shot CLI
		// isn't guaranteed to terminate on its own. test-helpers.ts runs it via
		// `execFileAsync`, which only resolves when the child exits; without this,
		// every e2e spec's provisioning hangs to the Playwright timeout.
		process.exit(process.exitCode ?? 0)
	})
