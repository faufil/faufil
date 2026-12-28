-- #875 — a magic-link sign-in on an `emailVerified: false` account with a real
-- password destroys that password (Better Auth's revokeUnprovenAccountAccess,
-- see packages/db/src/auth.ts). Every account already provisioned with a
-- password before this fix landed (cloud `provision-org` admins, self-hosted
-- `/setup` admins, plus any pre-#875 password-reset user not yet caught by
-- the new `onPasswordReset` hook) is still sitting at `email_verified = false`
-- and still exposed to that first magic-link use.
--
-- Data-only, hand-written (no schema change) — defensible here and only here
-- because Navis has no self-serve signup (ADR-0070: the public
-- `/sign-up/email` route is closed, `disableSignUp: true` on the magic-link
-- plugin). Nobody can have pre-planted a password on someone else's email, so
-- the attack `revokeUnprovenAccountAccess` guards against is structurally
-- impossible on this instance — a user who already holds a `credential`
-- account is, by construction, the person who set that password. Idempotent:
-- only touches users that (a) aren't already verified and (b) have a
-- `credential` account row.
UPDATE "users"
SET "email_verified" = true
WHERE "email_verified" = false
	AND EXISTS (
		SELECT 1 FROM "accounts"
		WHERE "accounts"."user_id" = "users"."id"
			AND "accounts"."provider_id" = 'credential'
	);
