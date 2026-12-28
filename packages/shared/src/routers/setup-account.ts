import { auth, db, eq, users } from '@faufil/db'
import type { CreateFirstAdminInput } from '@faufil/domain'

import { toSetupError } from './setup-error'

// Server-side account creation (the public HTTP sign-up route is closed),
// same primitive the integration-test fixtures use. Returns the new User's id.
export async function createFirstAccount({
	email,
	password,
	name,
}: CreateFirstAdminInput): Promise<string> {
	const signUp = await auth.api
		.signUpEmail({ body: { email, password, name } })
		.catch((error: unknown) => {
			throw toSetupError(error)
		})

	// This account is created by the person sitting at the console,
	// choosing their own password: there is no email to "prove" beyond that.
	// Leaving it at `emailVerified: false` (Better Auth's sign-up default)
	// exposes it to the magic-link plugin's `revokeUnprovenAccountAccess`,
	// which would delete this same password on first magic-link use.
	await db.update(users).set({ emailVerified: true }).where(eq(users.id, signUp.user.id))

	return signUp.user.id
}
