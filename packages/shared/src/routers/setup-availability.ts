import { db, users } from '@faufil/db'

import { isSelfHosted } from '../deployment-mode'

// The self-hosted first-run bootstrap. On a fresh self-hosted instance there is no
// way in: no `/signup`, and every other account path assumes a pre-existing Admin/invitation. This
// wizard creates the very first user + first Organization and promotes the user to Org ADMIN +
// Instance Manager, then locks itself the moment any account exists. Public (no session can exist
// yet), guarded server-side by `firstAdminSetupAvailable` — never trust the client's own read of
// `status`.
//
// Cloud is invite-only (waitlist → Faufil provisioning), so the wizard is
// unavailable there regardless of the users table — the `isSelfHosted()` half below.
export async function firstAdminSetupAvailable(): Promise<boolean> {
	if (!isSelfHosted()) return false
	const [anyUser] = await db.select({ id: users.id }).from(users).limit(1)
	return anyUser === undefined
}
