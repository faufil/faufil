// The cloud provisioning core. On the managed tier there is no
// self-serve signup (public route 403, `/setup` wizard disabled), so this is the one
// path that creates the first account of a new customer Organization: an operator runs
// the `provision:org` CLI (scripts/provision-org.ts) via `kubectl exec` in the api pod.
//
// It only orchestrates primitives that already exist (nothing here re-implements
// account/org creation): `auth.api.signUpEmail` (server-side, the public route being
// closed), `provisionOrganization` (Org + template seed, owner→ADMIN), and
// `auth.api.requestPasswordReset` (activation link). The admin becomes ADMIN of their
// Org and is deliberately **never** made Instance Manager.

import { randomBytes } from 'node:crypto'

import {
	auth,
	db,
	eq,
	markPasswordResetAsActivation,
	observeResetPasswordUrl,
	organizations,
	users,
	waitlistSignups,
} from '@faufil/db'
import { provisionOrganization } from '@faufil/shared'

import {
	type ProvisionChoiceInput,
	ProvisionError,
	validateProvisionChoice,
} from './provision-org-input'

export interface ProvisionOrgInput extends ProvisionChoiceInput {
	adminEmail: string
	/** The Organization's own name — never used as the admin's account name. */
	name: string
	/** The admin's own display name — shown as their identity everywhere (member list, message authorship, "Qui est sur le terrain"), distinct from the Organization's `name`. */
	adminName: string
	tag: string
	/** `--from-waitlist`: prefill locale, refuse a second provisioning, stamp on success. */
	fromWaitlist?: boolean
	/** `--force`: re-provision a waitlist row that already carries `provisionedAt`. */
	force?: boolean
	/** App PC `/reset-password` URL the activation link redirects to. */
	resetRedirectTo: string
	/**
	 * Called with the activation link the instant it's generated, *before* the
	 * (best-effort) email send, so the CLI can show the operator exactly what will go
	 * out before it leaves. Fires at most once, only for this admin's email.
	 */
	onActivationLink?: (url: string) => void
}

export interface ProvisionOrgResult {
	organizationId: string
	adminUserId: string
	/** From the waitlist row when `--from-waitlist`, else null. */
	locale: string | null
	/** The exact activation link (also emailed); null only if the reset couldn't be issued. */
	resetUrl: string | null
}

export { ProvisionError } // re-exported: the CLI and the tests import it from here

export async function provisionOrg(input: ProvisionOrgInput): Promise<ProvisionOrgResult> {
	const email = input.adminEmail.trim().toLowerCase()

	const choice = validateProvisionChoice(input)

	// Waitlist gate first: prefill locale and refuse a repeat provisioning unless forced.
	let locale: string | null = null
	let waitlistId: string | null = null
	if (input.fromWaitlist) {
		const [row] = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email))
		if (!row) throw new ProvisionError(`No waitlist signup found for ${email}.`)
		if (row.provisionedAt && !input.force) {
			throw new ProvisionError(
				`${email} was already provisioned on ${row.provisionedAt.toISOString()} — pass --force to re-run.`,
			)
		}
		locale = row.locale
		waitlistId = row.id
	}

	// Pre-check email + tag BEFORE creating anything, so a collision fails cleanly with
	// no orphan account. `tag` becomes a unique Better Auth `slug` inside
	// provisionOrganization, so a duplicate would otherwise blow up mid-transaction.
	const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, email))
	if (existingUser) throw new ProvisionError(`An account already exists for ${email}.`)
	const [tagOwner] = await db
		.select({ id: organizations.id })
		.from(organizations)
		.where(eq(organizations.tag, input.tag))
	if (tagOwner) throw new ProvisionError(`Organization tag "${input.tag}" is already taken.`)

	// Random thrown-away password: the admin sets their own via the reset link. This beats
	// a real shell account (which is scoped to an
	// operation_invitation). The account's `name` is the admin's own name, never the
	// Organization's (input.name), or the admin shows up everywhere — member list, message
	// authorship, "Qui est sur le terrain" — under the Organization's name instead of their own.
	const signUp = await auth.api.signUpEmail({
		body: { email, password: randomBytes(32).toString('base64url'), name: input.adminName },
	})

	try {
		const organization = await provisionOrganization({
			ownerUserId: signUp.user.id,
			name: input.name,
			tag: input.tag,
			tier: input.tier,
			...choice, // Activity and language of the copied Types
		})

		// Activation: fire the reset email AND capture the exact link. Email is
		// best-effort (OVH SPF/DKIM may not be live), so a send failure must not fail
		// provisioning — the observer captured the link before the send is attempted.
		let resetUrl: string | null = null
		// Guard on the email so a stray concurrent reset for another user can't be
		// mis-captured (the seam is process-global; this CLI is single-shot).
		observeResetPasswordUrl((info) => {
			if (info.email.toLowerCase() === email) {
				resetUrl = info.url
				// The observer fires inside sendResetPassword *before* its own
				// `await sendEmail(...)` (packages/db auth.ts), so this reaches the
				// operator before the link is actually sent.
				input.onActivationLink?.(info.url)
			}
		})
		// This admin has never had an account: `sendResetPassword` must send the
		// activation-flavored email (welcome + org name), not the "forgot password" one,
		// even though both fire through the exact same `requestPasswordReset` call below.
		markPasswordResetAsActivation({ email, organizationName: input.name })
		try {
			await auth.api.requestPasswordReset({ body: { email, redirectTo: input.resetRedirectTo } })
		} catch (emailError) {
			// The link is already captured (the observer fires before the send), so a
			// delivery failure — expected while OVH SPF/DKIM is being set up — must not fail
			// provisioning. Warn so a genuine non-delivery failure still leaves a trace.
			console.warn(
				`Reset email could not be sent (link still printed below): ${String(emailError)}`,
			)
		} finally {
			observeResetPasswordUrl(null)
			markPasswordResetAsActivation(null)
		}

		if (waitlistId) {
			await db
				.update(waitlistSignups)
				.set({ provisionedAt: new Date() })
				.where(eq(waitlistSignups.id, waitlistId))
		}

		return { organizationId: organization.id, adminUserId: signUp.user.id, locale, resetUrl }
	} catch (error) {
		// Roll back the just-created account so a retry is clean (façon setup.ts). Guard the
		// delete's own failure so it can never mask the original provisioning error. A partial
		// Better Auth org row (slug = tag) can survive and must be cleared before retrying the
		// *same* tag — same pre-existing limitation as setup.ts.
		await db
			.delete(users)
			.where(eq(users.id, signUp.user.id))
			.catch(() => {})
		throw error
	}
}
