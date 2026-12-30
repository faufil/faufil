// Better Auth instance — account/session/organization, backed by this package's
// Drizzle client. `apps/api` mounts `auth.handler` on `/api/auth/*`.
//
// Table naming: `usePlural: true` matches this project's snake_case-plural convention
// (`organizations`, not `organization`).

import {
	MAGIC_LINK_FIELD_CLIENT,
	SERVICE_ACCOUNT_MAGIC_LINK_CLIENT,
	UNIVERSAL_LINK_DOMAIN,
	escapeHtml,
	serverConfig,
} from '@faufil/domain'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { bearer, magicLink, organization, twoFactor } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'

import { prepareAccountDeletion } from './account-deletion'
import { revokeAllApplicationAccess } from './application-tokens'
import { agentAuthHooks } from './auth-agent-hooks'
import { apiKeyPlugin } from './auth-api-key'
import { applicationAccessPlugin } from './auth-application-access'
import { activationEmail, passwordResetEmail } from './auth-emails'
import { imageAuthHooks } from './auth-image-hooks'
import { magicLinkTwoFactorHook } from './auth-magic-link-two-factor'
import { oauthProviderPlugin } from './auth-oauth-provider'
import {
	getPendingActivation,
	notifyMagicLinkToken,
	notifyResetPasswordUrl,
} from './auth-observers'
import { AUTH_RATE_LIMIT_RULE, reportMagicLinkEmailFailure } from './auth-rate-limit-config'
import { resetPasswordEmailLink, resetPasswordTrustedOrigins } from './auth-reset-password-link'
import { db } from './db'
import { sendEmail } from './email'
import * as schema from './schema'
import { users } from './schema'

export {
	markPasswordResetAsActivation,
	observeMagicLinkToken,
	observeResetPasswordUrl,
	type PasswordResetActivationContext,
} from './auth-observers'

// Better Auth's own default (`resetPasswordTokenExpiresIn || 3600`), made explicit
// below so the emailed copy stating the duration can never drift from the value enforced.
const RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS = 60 * 60

const config = serverConfig()

export const auth = betterAuth({
	secret: config.authSecret,
	// Where this API itself is reachable — Better Auth needs it to build
	// absolute callback/redirect URLs (magic link, OAuth). Same env var already
	// reserved for this in apps/api/scripts/generate-openapi.ts.
	baseURL: config.apiBaseUrl,
	// Origine de l'App PC — même variable que le middleware CORS de apps/api, les deux
	// doivent rester en phase (cookie httpOnly, SameSite=Lax, un seul domaine
	// parent partagé en prod, mais des ports différents en dev qui restent cross-origin
	// au sens CORS/trustedOrigins même si same-site pour SameSite=Lax).
	//
	// FAUFIL_WEB_ORIGIN is comma-separated (faufil.app + faufil.org, the
	// standalone navis-website repo's waitlist form) — same split as apps/api's cors().
	// Plus App Terrain's reset `redirectTo`s: see auth-reset-password-link.ts.
	trustedOrigins: (request) => resetPasswordTrustedOrigins(config.webOrigins, request),
	// Login, password-reset requests and magic-link requests were
	// bruteforce-able without limit (50 wrong-password attempts, 50 plain 401s, no
	// 429). `customRules` overrides Better Auth's own hardcoded per-path defaults for
	// exactly these three endpoints so the threshold is Faufil's to configure
	// (AUTH_RATE_LIMIT_*), not an undocumented library constant.
	rateLimit: {
		enabled: config.authRateLimit.enabled,
		customRules: {
			'/sign-in/email': AUTH_RATE_LIMIT_RULE,
			'/sign-in/magic-link': AUTH_RATE_LIMIT_RULE,
			'/request-password-reset': AUTH_RATE_LIMIT_RULE,
		},
	},
	session: {
		// v1 friction for account deletion is a plain
		// confirmation screen, deliberately *not* a re-authentication. Better Auth
		// otherwise refuses `/delete-user` unless the session was created within
		// `freshAge` (24h by default), which would turn "confirm and it's done" into
		// "log out, log back in, then confirm" for anyone who has been signed in for a
		// day — precisely the re-auth this flow avoids on purpose. `0` disables that check.
		// Session age is no proof of identity.
		freshAge: 0,
	},
	user: {
		deleteUser: {
			// Deletion goes through Better Auth rather than a
			// hand-rolled `DELETE users`, so the auth teardown (accounts, sessions,
			// two-factor) stays the library's job and the verified-link flow can be
			// switched on later without a rewrite.
			enabled: true,
			// Runs before the row goes. Two things the database cannot express on its
			// own: the last-Admin guard, and closing a live Assignment. What the rest
			// calls "anonymization" is already the schema's doing — every FK
			// carrying shared history is ON DELETE SET NULL, so the rows
			// survive and lose only the name.
			//
			// Throwing here aborts the deletion: the guard refuses before anything has
			// been mutated. The window between this hook and the delete itself is not
			// transactional (an accepted trade-off) — if the
			// delete failed afterwards, the User would remain with an already-ended
			// Assignment, which is recoverable and idempotent, unlike a half-deleted
			// account.
			beforeDelete: async (user: { id: string }) => {
				await prepareAccountDeletion(user.id)
			},
		},
	},
	databaseHooks: { ...agentAuthHooks, ...imageAuthHooks },
	// top-level so it runs before `bearer()`'s hook (auth-magic-link-two-factor.ts).
	hooks: { after: magicLinkTwoFactorHook },
	database: drizzleAdapter(db, {
		provider: 'pg',
		schema,
		usePlural: true,
	}),
	emailAndPassword: {
		enabled: true,
		resetPasswordTokenExpiresIn: RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS,
		// There is no self-serve signup in either deployment tier. The
		// public HTTP `POST /api/auth/sign-up/email` route is blocked at the Hono layer
		// (apps/api/src/index.ts) rather than via Better Auth's `disableSignUp`: that
		// flag would also block the *server-side* `auth.api.signUpEmail`, which the
		// guarded flows (the self-hosted `/setup` wizard, the cloud provisioning CLI)
		// and the integration-test fixtures still legitimately use. `enabled` stays
		// true — password sign-in and reset must keep working; only the anonymous
		// public sign-up hole is what gets closed.
		// This one call also carries provision-org's brand-new-account activation
		// link (see `markPasswordResetAsActivation` above): a stranger who never had an
		// account must not read "réinitialisation de votre mot de passe" and wonder
		// whether their account is being attacked.
		sendResetPassword: async ({ user, url: betterAuthUrl, token }) => {
			// Never a `faufil://` address, whatever the app asked for.
			const url = resetPasswordEmailLink({ betterAuthUrl, token, email: user.email, config })
			notifyResetPasswordUrl({ email: user.email, url })
			const pendingActivation = getPendingActivation()
			const activation =
				pendingActivation?.email.toLowerCase() === user.email.toLowerCase()
					? pendingActivation
					: null
			const { subject, html } = activation
				? activationEmail(url, activation.organizationName)
				: passwordResetEmail(url)
			// fire-and-forget: awaiting the SMTP round trip here made this
			// endpoint's response time an account-existence oracle (existing address
			// ~130ms vs unknown ~8ms, since the unknown-email branch above returns
			// before ever reaching this hook). Same idiom as feedback.ts's operator
			// notification.
			void sendEmail({ to: user.email, subject, html }).catch((error: unknown) => {
				console.error('[auth] password reset email failed', error)
			})
		},
		// Faufil has no email-verification flow (no `sendVerificationEmail`
		// below), so an account created outside an invitation (provision-org's
		// cloud admin, /setup's self-hosted bootstrap admin) stays
		// `emailVerified: false` forever despite carrying a real password. Better
		// Auth's magic-link plugin then treats that password as unproven and
		// deletes it on first magic-link use (`revokeUnprovenAccountAccess`).
		// Completing a password-reset link is exactly the same proof of mailbox
		// control a magic link gives — it must count as one too, closing the hole
		// without weakening Better Auth's guard for anyone else.
		onPasswordReset: async ({ user }) => {
			await revokeAllApplicationAccess(user.id, 'passwordReset') // A new password cuts Applications.
			if (user.emailVerified) return
			await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id))
		},
	},
	plugins: [
		// App Terrain (React Native bare, no cookie jar) authenticates via a `set-auth-token`
		// response header instead — App PC keeps using the httpOnly cookie session untouched,
		// this plugin only adds the extra header alongside it.
		bearer(),
		magicLink({
			// Bumped from the 5min default: generous enough for a degraded field network /
			// a delayed email check. One global setting for the whole plugin (no per-call
			// override in this Better Auth version), so it applies to App PC's web flow too.
			expiresIn: 20 * 60,
			// A magic-link request for an *unknown* email must not
			// silently create an account: that was the last open self-serve signup
			// hole (the `/sign-up/email` route is already blocked). Account
			// creation now only happens through the join-link-gated server path
			// (apps/api/src/join-account.ts), which creates the user row itself before
			// sending the link. Existing users' magic-link sign-in is unaffected.
			disableSignUp: true,
			// self-hosted SMTP via packages/db/src/email.ts, no
			// transactional-email provider SDK.
			sendMagicLink: async ({ email, url, token, metadata }) => {
				// A public-link exchange mints a session for a service
				// account with no real inbox: capture the token for the
				// process-global observer above and return WITHOUT calling
				// `sendEmail` at all. This is the one legitimate reason to skip the
				// send entirely — every other branch below still emails a real
				// human.
				if (metadata?.client === SERVICE_ACCOUNT_MAGIC_LINK_CLIENT) {
					notifyMagicLinkToken({ email, token })
					return
				}
				// App Terrain marks its own request with `metadata.client: 'field'`
				// (apps/field/src/lib/auth-client.ts) — the only way to tell it apart
				// from App PC's request here, since both share this one plugin
				// instance/callback. Field gets a Universal Link/App Link built from
				// the raw `token` instead of Better Auth's own `url` (which points at
				// `/magic-link/verify`, a web redirect App Terrain has no cookie jar
				// to receive): `magicLink.verify({ token })` called without a
				// `callbackURL` already returns the session/bearer token directly
				// (by design). `https://` on the fixed
				// `UNIVERSAL_LINK_DOMAIN` rather than the bare `faufil://` scheme:
				// opens the app directly when installed (same token handling,
				// `useMagicLinkDeepLink`'s extraction is scheme-agnostic), falls back
				// to a web page instead of silently doing nothing when it isn't. The
				// `faufil://` scheme stays registered app-side as an additive
				// fallback/dev convenience, just no longer what this email sends.
				// fire-and-forget in both branches below: awaiting the SMTP round
				// trip here dilated the response by however long delivery took (~177ms
				// measured), the same class of timing leak `sendResetPassword` above had.
				// Better Auth's own magic-link route always calls this hook regardless of
				// whether the email is unknown, so equalizing timing wouldn't even close
				// an oracle here — the point is to stop paying the delivery latency at
				// all on this response path.
				if (metadata?.client === MAGIC_LINK_FIELD_CLIENT) {
					const deepLink = `https://${UNIVERSAL_LINK_DOMAIN}/verify?token=${encodeURIComponent(token)}`
					void sendEmail({
						to: email,
						subject: 'Votre lien de connexion Faufil Terrain',
						html: `<p>Ouvrez ce lien sur votre téléphone pour vous connecter à Faufil Terrain : <a href="${escapeHtml(deepLink)}">${escapeHtml(deepLink)}</a></p><p>Ce lien expire dans 20 minutes et ne peut être utilisé qu'une seule fois.</p>`,
					}).catch(reportMagicLinkEmailFailure)
					return
				}
				void sendEmail({
					to: email,
					subject: 'Votre lien de connexion Faufil',
					html: `<p>Cliquez sur ce lien pour vous connecter : <a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p><p>Ce lien expire dans 20 minutes et ne peut être utilisé qu'une seule fois.</p>`,
				}).catch(reportMagicLinkEmailFailure)
			},
		}),
		// TOTP only, no SMS OTP. Also asked after a magic link (`hooks` above).
		twoFactor({ issuer: 'Faufil' }),
		// Instance API keys (closed-list permissions, see auth-api-key.ts).
		apiKeyPlugin(),
		oauthProviderPlugin(), // Applications (OAuth 2.1, code + PKCE).
		applicationAccessPlugin(),
		organization({
			// Renamed off the plugin's default `organization`/`member`/`invitation`
			// model names — those collide with Faufil's own domain tables of (almost)
			// the same name (`organizations` — Tier, tag, see packages/db/src/schema.ts).
			// `usePlural: true` above pluralizes these to `auth_organizations`,
			// `auth_members`, `auth_invitations`.
			schema: {
				organization: { modelName: 'authOrganization' },
				member: {
					modelName: 'authMember',
					// Faufil-specific OrganizationRole/MembershipStatus (naming
					// from docs/naming-en.md) — named `organizationRole`/`membershipStatus`,
					// NOT `role`/`status`: Better Auth's `member` model already has its own
					// built-in `role` column (hardcoded to `'owner'` for the org creator by
					// its `createOrganization` internals) — an additionalField named `role`
					// collides with it instead of adding a new column, so Better Auth's own
					// `'owner'` value would land in Faufil's column and violate its CHECK
					// constraint. Stored as plain text (Better Auth's additionalFields have
					// no enum type); validity enforced by a hand-written CHECK constraint in
					// the migration (not by auth-schema.ts, which stays machine-generated)
					// and by the Zod schemas in @faufil/domain at the tRPC layer. Better
					// Auth's own `role` column is left unused.
					// Defaults matter here: Better Auth auto-creates the `authMember` row
					// for the org creator during `createOrganization`, without our
					// application code in the loop — a creator becomes ADMIN/ACTIVE by
					// default, which is the only sensible default for "the person who
					// just created this Organization".
					additionalFields: {
						organizationRole: { type: 'string', required: true, defaultValue: 'ADMIN' },
						membershipStatus: { type: 'string', required: true, defaultValue: 'ACTIVE' },
					},
				},
				invitation: { modelName: 'authInvitation' },
			},
		}),
	],
})
