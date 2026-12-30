// `provision:org` CLI, the only account-creation path on the managed cloud tier
// (public signup is 403, the `/setup` wizard is self-hosted-only). Run it in prod via `kubectl
// exec` in the running api pod, so it reuses the pod's env/secrets/DB with no new network surface:
//
//   kubectl exec -it deploy/api -n navis -- \
//     pnpm --filter @faufil/api provision:org --admin-email a@b.c --admin-name "Jane Doe" --name "Org" --tag ORG --tier FREE
//
// Waitlist form (prefills locale, refuses a second run without --force, stamps the row):
//   pnpm --filter @faufil/api provision:org --from-waitlist a@b.c --admin-name "Jane Doe" --name "Org" --tag ORG --tier FREE
//
// All orchestration lives in ../src/provision-org.ts (testable); this file is only argv
// parsing + human-readable output. It prints the activation link to stdout as the
// reliable fallback while OVH email deliverability (SPF/DKIM) is being set up.

import { pool } from '@faufil/db'
import type { OrganizationTier } from '@faufil/domain'

import { ProvisionError, provisionOrg } from '../src/provision-org'
import { ProvisionWebOriginError, resolveProvisionWebOrigin } from '../src/provision-web-origin'

// Accepts both `--key=value` and `--key value`; a `--key` with no value (or followed by
// another `--flag`) is a boolean flag.
function parseArgs(argv: string[]): { flags: Set<string>; values: Map<string, string> } {
	const flags = new Set<string>()
	const values = new Map<string, string>()
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]
		if (!arg?.startsWith('--')) continue
		const body = arg.slice(2)
		const eq = body.indexOf('=')
		if (eq !== -1) {
			values.set(body.slice(0, eq), body.slice(eq + 1))
			continue
		}
		const next = argv[i + 1]
		if (next !== undefined && !next.startsWith('--')) {
			values.set(body, next)
			i++
		} else {
			flags.add(body)
		}
	}
	return { flags, values }
}

async function main(): Promise<void> {
	const { flags, values } = parseArgs(process.argv.slice(2))

	const fromWaitlistEmail = values.get('from-waitlist')
	const adminEmail = fromWaitlistEmail ?? values.get('admin-email')
	const adminName = values.get('admin-name')
	const name = values.get('name')
	const tag = values.get('tag')
	const tier = values.get('tier')

	if (!adminEmail || !adminName || !name || !tag || !tier) {
		console.error(
			'Usage:\n' +
				'  provision:org --admin-email <email> --admin-name <admin name> --name <org name> --tag <tag> --tier <FREE|PAID> [--activity <id>] [--locale <fr|en>]\n' +
				'  provision:org --from-waitlist <email> --admin-name <admin name> --name <org name> --tag <tag> --tier <FREE|PAID> [--activity <id>] [--locale <fr|en>] [--force]',
		)
		process.exitCode = 1
		return
	}

	// Resolve the activation-link origin before creating anything or sending
	// mail. In production a missing FAUFIL_WEB_ORIGIN is a hard stop (no silent
	// cleartext-localhost link to a real customer); local dev still needs no config.
	let resetRedirectTo: string
	try {
		// Exception: this guard needs to know whether FAUFIL_WEB_ORIGIN was *set at all*
		// (server-config would hand back its localhost default), so it reads the raw value.
		const webOrigin = resolveProvisionWebOrigin({
			webOrigin: process.env.FAUFIL_WEB_ORIGIN,
			isProduction: process.env.NODE_ENV === 'production',
		})
		// `context=activation` lets the App PC screen greet a brand-new admin instead of talking
		// about a "reset"; `organizationName` lets it show the App PC's branding "quand il
		// est disponible" — the org's own display name is only known here, at provisioning
		// time, never derivable from the token alone. `email` lets the screen sign the admin
		// straight in without making them retype the address Faufil already knows (Better
		// Auth's `/reset-password` token never carries it). Built via
		// URLSearchParams (not string concat) so a name with spaces/accents/`&` round-trips
		// correctly; Better Auth's own redirect then appends `?token=...` via
		// `URLSearchParams.set`, merging cleanly with the rest.
		const resetRedirectParams = new URLSearchParams({
			context: 'activation',
			organizationName: name,
			email: adminEmail,
		})
		resetRedirectTo = `${webOrigin}/reset-password?${resetRedirectParams.toString()}`
	} catch (error) {
		if (error instanceof ProvisionWebOriginError) {
			console.error(`✗ ${error.message}`)
			process.exitCode = 1
			return
		}
		throw error
	}
	// Show the operator the origin the link will use, before any account or email.
	console.log(`  Activation links will redirect to: ${resetRedirectTo}`)

	const result = await provisionOrg({
		adminEmail,
		adminName,
		name,
		tag,
		tier: tier.toUpperCase() as OrganizationTier,
		activity: values.get('activity'),
		locale: values.get('locale'),
		fromWaitlist: fromWaitlistEmail !== undefined,
		force: flags.has('force'),
		resetRedirectTo,
		// Printed the instant it's generated, before the (best-effort) send —
		// so the operator sees exactly what will go out.
		onActivationLink: (url) => {
			console.log('  Activation link (about to be emailed) — hand it to the admin:')
			console.log(`  ${url}`)
		},
	})

	console.log(
		`✓ Provisioned Organization ${result.organizationId} — ${adminEmail} is ADMIN (not Instance Manager).`,
	)
	if (result.locale) console.log(`  Waitlist locale: ${result.locale}`)
	// The link itself was already printed above (onActivationLink), before the send;
	// here we only flag the case where none could be issued at all.
	if (!result.resetUrl) {
		console.log(
			'  ⚠ Could not issue an activation link; the admin can use "Forgot password" on the App PC login page.',
		)
	}
}

main()
	.then(() => pool.end())
	.then(() => process.exit(process.exitCode ?? 0))
	.catch(async (error) => {
		if (error instanceof ProvisionError) console.error(`✗ ${error.message}`)
		else console.error(error)
		await pool.end()
		process.exit(1)
	})
